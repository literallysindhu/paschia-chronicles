import * as THREE from 'three'; import { Player } from '../game/Player'; import { InteractionSystem } from '../game/Interaction'; import { World } from './World';
export type GameMode = 'menu'|'narration'|'town'|'cutscene'|'end';
export class SceneManager { mode: GameMode = 'menu'; constructor(public camera: THREE.PerspectiveCamera, public player: Player, public world: World, public interactions: InteractionSystem) {} set(mode: GameMode) { this.mode = mode; } }
