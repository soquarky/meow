export interface Player {
  id: string;
  x: number;
  y: number;
  color: string;
  health: number;
  armor: number;
  energy: number;
  isCamping?: boolean;
  campTimer?: number;
  weapon: WeaponType;
  kills: number;
  rotation: number;
}

export type WeaponType = 'assault' | 'sniper' | 'shotgun' | 'smg';

export interface Weapon {
  type: WeaponType;
  damage: number;
  range: number;
  fireRate: number;
  recoil: number;
  spread: number;
  ammo: number;
  maxAmmo: number;
}

export interface LootItem {
  id: string;
  type: 'health' | 'armor' | 'ammo' | 'weapon';
  weaponType?: WeaponType;
  x: number;
  y: number;
  amount?: number;
}

export interface Particle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  type: 'blood' | 'spark' | 'smoke' | 'muzzle';
}

export interface EnvironmentObject {
  id: string;
  type: 'tree' | 'rock' | 'building' | 'bush' | 'water';
  x: number;
  y: number;
  size: number;
  rotation: number;
}
