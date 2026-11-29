use anchor_lang::prelude::*;
use anchor_lang::system_program;

declare_id!("CE1TZ5bVsMoi9K4xVAdRpRQQuAqynE8AiY6Lb6FyQ4W1");

pub const SIDE_RED: u8 = 1;
pub const SIDE_BLUE: u8 = 2;
pub const WINNER_DRAW: u8 = 3;

#[program]
pub mod byte_royale_arena {
    use super::*;

    /// Opens a new on-chain match escrow PDA for a Byte Royale run.
    pub fn initialize_match(ctx: Context<InitializeMatch>, match_id: String) -> Result<()> {
        require!(!match_id.is_empty() && match_id.len() <= 32, ArenaError::InvalidMatchId);

        let match_account = &mut ctx.accounts.match_account;
        match_account.host = ctx.accounts.host.key();
        match_account.match_id = match_id.clone();
        match_account.status = MatchStatus::Active;
        match_account.winner = 0;
        match_account.red_towers_destroyed = 0;
        match_account.blue_towers_destroyed = 0;
        match_account.red_pool_lamports = 0;
        match_account.blue_pool_lamports = 0;
        match_account.red_votes = 0;
        match_account.blue_votes = 0;
        match_account.result_hash = [0u8; 32];
        match_account.created_at = Clock::get()?.unix_timestamp;
        match_account.settled_at = 0;
        match_account.bump = ctx.bumps.match_account;

        emit!(MatchInitialized {
            match_id,
            host: match_account.host,
            match_pda: match_account.key(),
        });

        Ok(())
    }

    /// Spectator stakes SOL onto Red (1) or Blue (2) inside the Match PDA escrow.
    pub fn place_prediction(
        ctx: Context<PlacePrediction>,
        _match_id: String,
        side: u8,
        amount_lamports: u64,
    ) -> Result<()> {
        require!(
            side == SIDE_RED || side == SIDE_BLUE,
            ArenaError::InvalidSide
        );
        require!(amount_lamports >= 100_000, ArenaError::StakeTooSmall);

        let match_account = &mut ctx.accounts.match_account;
        require!(
            match_account.status == MatchStatus::Active,
            ArenaError::MatchAlreadySettled
        );

        let cpi_ctx = CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            system_program::Transfer {
                from: ctx.accounts.spectator.to_account_info(),
                to: match_account.to_account_info(),
            },
        );
        system_program::transfer(cpi_ctx, amount_lamports)?;

        if side == SIDE_RED {
            match_account.red_pool_lamports = match_account
                .red_pool_lamports
                .checked_add(amount_lamports)
                .ok_or(ArenaError::MathOverflow)?;
            match_account.red_votes = match_account
                .red_votes
                .checked_add(1)
                .ok_or(ArenaError::MathOverflow)?;
        } else {
            match_account.blue_pool_lamports = match_account
                .blue_pool_lamports
                .checked_add(amount_lamports)
                .ok_or(ArenaError::MathOverflow)?;
            match_account.blue_votes = match_account
                .blue_votes
                .checked_add(1)
                .ok_or(ArenaError::MathOverflow)?;
        }

        let ticket = &mut ctx.accounts.ticket;
        ticket.match_pda = match_account.key();
        ticket.spectator = ctx.accounts.spectator.key();
        ticket.side = side;
        ticket.amount_lamports = amount_lamports;
        ticket.claimed = false;
        ticket.bump = ctx.bumps.ticket;

        emit!(PredictionPlaced {
            match_id: match_account.match_id.clone(),
            spectator: ticket.spectator,
            side,
            amount_lamports,
        });

        Ok(())
    }

    /// Host records final battle outcome and SHA-256 digest on-chain.
    pub fn record_match_result(
        ctx: Context<RecordMatchResult>,
        _match_id: String,
        winner: u8,
        red_towers_destroyed: u8,
        blue_towers_destroyed: u8,
        result_hash: [u8; 32],
    ) -> Result<()> {
        require!(
            winner == SIDE_RED || winner == SIDE_BLUE || winner == WINNER_DRAW,
            ArenaError::InvalidWinner
        );

        let match_account = &mut ctx.accounts.match_account;
        require!(
            match_account.status == MatchStatus::Active,
            ArenaError::MatchAlreadySettled
        );

        match_account.status = MatchStatus::Settled;
        match_account.winner = winner;
        match_account.red_towers_destroyed = red_towers_destroyed;
        match_account.blue_towers_destroyed = blue_towers_destroyed;
        match_account.result_hash = result_hash;
        match_account.settled_at = Clock::get()?.unix_timestamp;

        emit!(MatchSettled {
            match_id: match_account.match_id.clone(),
            winner,
            red_towers_destroyed,
            blue_towers_destroyed,
            result_hash,
        });

        Ok(())
    }

    /// Winning spectator (or any spectator on Draw) claims payout from the Match PDA.
    pub fn claim_reward(ctx: Context<ClaimReward>, _match_id: String) -> Result<()> {
        let match_account = &mut ctx.accounts.match_account;
        let ticket = &mut ctx.accounts.ticket;

        require!(
            match_account.status == MatchStatus::Settled,
            ArenaError::MatchNotSettled
        );
        require!(!ticket.claimed, ArenaError::AlreadyClaimed);

        let total_pool = match_account
            .red_pool_lamports
            .checked_add(match_account.blue_pool_lamports)
            .ok_or(ArenaError::MathOverflow)?;

        let payout: u64 = if match_account.winner == WINNER_DRAW {
            ticket.amount_lamports
        } else {
            require!(ticket.side == match_account.winner, ArenaError::NotAWinner);
            let winning_pool = if match_account.winner == SIDE_RED {
                match_account.red_pool_lamports
            } else {
                match_account.blue_pool_lamports
            };
            require!(winning_pool > 0, ArenaError::MathOverflow);
            ((ticket.amount_lamports as u128)
                .checked_mul(total_pool as u128)
                .ok_or(ArenaError::MathOverflow)?
                / (winning_pool as u128)) as u64
        };

        let rent = Rent::get()?;
        let min_balance = rent.minimum_balance(match_account.to_account_info().data_len());
        let available = match_account
            .to_account_info()
            .lamports()
            .saturating_sub(min_balance);
        let transfer_amount = payout.min(available);
        require!(transfer_amount > 0, ArenaError::InsufficientEscrow);

        **match_account.to_account_info().try_borrow_mut_lamports()? -= transfer_amount;
        **ctx.accounts.spectator.to_account_info().try_borrow_mut_lamports()? += transfer_amount;

        ticket.claimed = true;

        emit!(RewardClaimed {
            match_id: match_account.match_id.clone(),
            spectator: ticket.spectator,
            payout_lamports: transfer_amount,
        });

        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(match_id: String)]
pub struct InitializeMatch<'info> {
    #[account(
        init,
        payer = host,
        space = 8 + MatchAccount::INIT_SPACE,
        seeds = [b"match", match_id.as_bytes()],
        bump
    )]
    pub match_account: Account<'info, MatchAccount>,
    #[account(mut)]
    pub host: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(match_id: String)]
pub struct PlacePrediction<'info> {
    #[account(
        mut,
        seeds = [b"match", match_id.as_bytes()],
        bump = match_account.bump
    )]
    pub match_account: Account<'info, MatchAccount>,
    #[account(
        init,
        payer = spectator,
        space = 8 + PredictionTicket::INIT_SPACE,
        seeds = [b"ticket", match_account.key().as_ref(), spectator.key().as_ref()],
        bump
    )]
    pub ticket: Account<'info, PredictionTicket>,
    #[account(mut)]
    pub spectator: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(match_id: String)]
pub struct RecordMatchResult<'info> {
    #[account(
        mut,
        has_one = host,
        seeds = [b"match", match_id.as_bytes()],
        bump = match_account.bump
    )]
    pub match_account: Account<'info, MatchAccount>,
    pub host: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(match_id: String)]
pub struct ClaimReward<'info> {
    #[account(
        mut,
        seeds = [b"match", match_id.as_bytes()],
        bump = match_account.bump
    )]
    pub match_account: Account<'info, MatchAccount>,
    #[account(
        mut,
        has_one = spectator,
        seeds = [b"ticket", match_account.key().as_ref(), spectator.key().as_ref()],
        bump = ticket.bump
    )]
    pub ticket: Account<'info, PredictionTicket>,
    #[account(mut)]
    pub spectator: Signer<'info>,
}

#[account]
#[derive(InitSpace)]
pub struct MatchAccount {
    pub host: Pubkey,
    #[max_len(32)]
    pub match_id: String,
    pub status: MatchStatus,
    pub winner: u8,
    pub red_towers_destroyed: u8,
    pub blue_towers_destroyed: u8,
    pub red_pool_lamports: u64,
    pub blue_pool_lamports: u64,
    pub red_votes: u32,
    pub blue_votes: u32,
    pub result_hash: [u8; 32],
    pub created_at: i64,
    pub settled_at: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct PredictionTicket {
    pub match_pda: Pubkey,
    pub spectator: Pubkey,
    pub side: u8,
    pub amount_lamports: u64,
    pub claimed: bool,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum MatchStatus {
    Active,
    Settled,
}

#[event]
pub struct MatchInitialized {
    pub match_id: String,
    pub host: Pubkey,
    pub match_pda: Pubkey,
}

#[event]
pub struct PredictionPlaced {
    pub match_id: String,
    pub spectator: Pubkey,
    pub side: u8,
    pub amount_lamports: u64,
}

#[event]
pub struct MatchSettled {
    pub match_id: String,
    pub winner: u8,
    pub red_towers_destroyed: u8,
    pub blue_towers_destroyed: u8,
    pub result_hash: [u8; 32],
}

#[event]
pub struct RewardClaimed {
    pub match_id: String,
    pub spectator: Pubkey,
    pub payout_lamports: u64,
}

#[error_code]
pub enum ArenaError {
    #[msg("Match ID must be 1..32 characters.")]
    InvalidMatchId,
    #[msg("Prediction side must be 1 (Red) or 2 (Blue).")]
    InvalidSide,
    #[msg("Minimum prediction stake is 0.0001 SOL.")]
    StakeTooSmall,
    #[msg("Match is already settled.")]
    MatchAlreadySettled,
    #[msg("Match has not been settled yet.")]
    MatchNotSettled,
    #[msg("Winner code must be 1 (Red), 2 (Blue), or 3 (Draw).")]
    InvalidWinner,
    #[msg("Prediction does not match the winning side.")]
    NotAWinner,
    #[msg("Reward has already been claimed.")]
    AlreadyClaimed,
    #[msg("Arithmetic overflow.")]
    MathOverflow,
    #[msg("Insufficient escrow balance.")]
    InsufficientEscrow,
}
