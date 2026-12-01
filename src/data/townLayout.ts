/** World-space landmarks and footprints used by the scene, objective HUD, and radar. */
export type Vec2 = readonly [number, number];
export type HouseArchetype =
  | 'baker'
  | 'family'
  | 'crooked-cabin'
  | 'blue-shutter'
  | 'stone'
  | 'farmhouse'
  | 'red-roof'
  | 'attic-swing'
  | 'sindhu';

export interface HouseLayout {
  id: HouseArchetype;
  label: string;
  position: Vec2;
  rotation: number;
  width: number;
  depth: number;
  height: number;
  wall: number;
  roof: number;
}

export const TOWN_LAYOUT = {
  entrance: [0, 2] as Vec2,
  market: [0, 62] as Vec2,
  cottage: [-38, 36.7] as Vec2,
  road: { start: 0, end: 62, width: 7 },
  specialHouse: {
    id: 'sindhu',
    label: "Elfie's Cottage",
    position: [-38, 36.7] as Vec2,
    rotation: 0,
    width: 15,
    depth: 15,
    height: 6.6,
    roof: 0x76504a,
    wall: 0xead8bd
  } as HouseLayout,
  houses: [
    { id: 'baker', label: "Baker's House", position: [-10, 0], rotation: -Math.PI / 2, width: 7.8, depth: 8, height: 4.2, roof: 0x9b3733, wall: 0xa9644b },
    { id: 'family', label: 'The Frost Family', position: [10, 8], rotation: Math.PI / 2, width: 7.2, depth: 7.5, height: 6.4, roof: 0x39739a, wall: 0xd2b88b },
    { id: 'crooked-cabin', label: 'Crooked Cabin', position: [-10, 20], rotation: -Math.PI / 2, width: 6.7, depth: 7.2, height: 3.8, roof: 0x35634b, wall: 0x85654f },
    { id: 'blue-shutter', label: "Rashia's House", position: [10, 22], rotation: Math.PI / 2, width: 7.5, depth: 8.2, height: 4.3, roof: 0x446a9b, wall: 0x9db8c1 },
    { id: 'stone', label: 'Stone Cottage', position: [-10, 44], rotation: -Math.PI / 2, width: 8, depth: 7.5, height: 4.8, roof: 0x354258, wall: 0x777a76 },
    { id: 'farmhouse', label: 'Long Low Farmhouse', position: [10, 46], rotation: Math.PI / 2, width: 9, depth: 7, height: 3.6, roof: 0x795b3b, wall: 0xb18a5d },
    { id: 'red-roof', label: 'Red Roof House', position: [-20, 54], rotation: -Math.PI / 2, width: 7.8, depth: 8.3, height: 4.6, roof: 0xaa3e3a, wall: 0xe0c9a2 },
    { id: 'attic-swing', label: 'Attic Swing Cottage', position: [20, 54], rotation: Math.PI / 2, width: 7, depth: 7.8, height: 4.4, roof: 0x69527b, wall: 0xc3ac91 }
  ] as HouseLayout[],
  lamps: [
    [-4.25, 4], [4.25, 4],
    [-4.25, 14], [4.25, 14],
    [-4.25, 25], [4.25, 25],
    [-4.25, 29.5], [4.25, 34],
    [-4.25, 38], [4.25, 42],
    [-4.25, 49], [4.25, 49],
    [-11, 25.2], [-18, 25.2], [-25, 25.2], [-32, 25.2]
  ] as Vec2[],
  marketLamps: [
    [-11.8, 52.4], [11.8, 52.4],
    [-12.2, 62], [12.2, 62],
    [-11.8, 71.6], [11.8, 71.6],
    [-5.5, 72.4], [5.5, 72.4]
  ] as Vec2[],
  // TODO(arthur-house): Temporary home using the existing Crooked Cabin. Redesign and furnish Arthur's house in a later phase.
  arthurHouse: {
    houseId: 'crooked-cabin' as HouseArchetype,
    doorAnchor: [-6.32, 0, 20] as readonly [number, number, number],
    windowAnchor: [-6.0, 2.0, 20] as readonly [number, number, number],
    walkPath: [
      [6.3, 0, 57.32],
      [3.1, 0, 54.4],
      [0.0, 0, 50.8],
      [0.0, 0, 36.0],
      [0.0, 0, 20.0],
      [-3.9, 0, 20.0],
      [-5.45, 0, 20.0]
    ] as ReadonlyArray<readonly [number, number, number]>
  },
  rashiaHouse: {
    houseId: 'blue-shutter' as HouseArchetype,
    doorAnchor: [5.85, 0, 22] as readonly [number, number, number],
    porchSpawn: [4.35, 1.6, 22] as readonly [number, number, number],
    interiorOrigin: [85, 0, 22] as readonly [number, number, number]
  },
  trees: [[-18, 8], [17, 19], [-17, 32], [18, 44], [-17, 56], [17, 57], [-48.5, 29], [-48.5, 45.5], [-5.2, 76.5], [5.2, 76.5]] as Vec2[]
} as const;
