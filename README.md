# Byte Royale: Arena On-Chain

Juego web 2D competitivo 1v1 estilo Clash Royale minimalista diseñado para **Byte Arena** (`https://bytearena.fun`) en la hackathon **Dev3Pack** (*Best Solana game using Byte*).

## Desarrollo local

```bash
npm install
npm run dev
```

## Build estático para Netlify Drop

```bash
npm run build
```

Luego arrastra la carpeta `dist/` a [Netlify Drop](https://app.netlify.com/drop).

## API Global en Navegador (para Agentes de Byte)

- Leer estado completo: `window.getGameState()`
- Ejecutar jugada: `window.executeAgentAction("red" | "blue", "Golem" | "Arquero" | "Enjambre" | "Bola de Fuego", "top" | "bottom")`
