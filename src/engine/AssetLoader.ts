export type AssetKey =
  | 'arena_bg'
  | 'golem_red'
  | 'golem_blue'
  | 'arquero_red'
  | 'arquero_blue'
  | 'enjambre_red'
  | 'enjambre_blue'
  | 'tower_defense_red'
  | 'tower_defense_blue'
  | 'tower_main_red'
  | 'tower_main_blue'
  | 'fireball';

const ASSET_PATHS: Record<AssetKey, string> = {
  arena_bg: '/assets/arena_bg.png',
  golem_red: '/assets/golem_red.png',
  golem_blue: '/assets/golem_blue.png',
  arquero_red: '/assets/arquero_red.png',
  arquero_blue: '/assets/arquero_blue.png',
  enjambre_red: '/assets/enjambre_red.png',
  enjambre_blue: '/assets/enjambre_blue.png',
  tower_defense_red: '/assets/tower_defense_red.png',
  tower_defense_blue: '/assets/tower_defense_blue.png',
  tower_main_red: '/assets/tower_main_red.png',
  tower_main_blue: '/assets/tower_main_blue.png',
  fireball: '/assets/fireball.png',
};

class AssetLoader {
  private readonly images = new Map<AssetKey, HTMLImageElement>();
  private initialized = false;

  public preloadAll(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    (Object.keys(ASSET_PATHS) as AssetKey[]).forEach((key) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = ASSET_PATHS[key];
      this.images.set(key, img);
    });
  }

  public get(key: AssetKey): HTMLImageElement | null {
    this.preloadAll();
    const img = this.images.get(key);
    if (!img || !img.complete || img.naturalWidth === 0) {
      return null;
    }
    return img;
  }

  public getCardAssetPath(cardName: string, owner: 'red' | 'blue'): string {
    if (cardName === 'Bola de Fuego') return ASSET_PATHS.fireball;
    if (cardName === 'Golem') return owner === 'red' ? ASSET_PATHS.golem_red : ASSET_PATHS.golem_blue;
    if (cardName === 'Arquero') return owner === 'red' ? ASSET_PATHS.arquero_red : ASSET_PATHS.arquero_blue;
    return owner === 'red' ? ASSET_PATHS.enjambre_red : ASSET_PATHS.enjambre_blue;
  }
}

export const assetLoader = new AssetLoader();
