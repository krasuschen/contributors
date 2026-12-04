// Where the tank sits in world space, how the 3/4 camera frames it, and how the
// simulation's pixel coordinates map onto it. Imported by every other scene module.
import * as T from 'three'
import {
  AQUARIUM_HEIGHT, AQUARIUM_WIDTH, TANK_BOTTOM, TANK_LEFT, TANK_RIGHT, WATERLINE_Y
} from './metrics.js'

export const WORLD_W = 24
export const WORLD_H = 14
export const CAMERA_FOV = 18

// 3/4 isometric framing matched to the Contributor Plaza scene: the tank reads as
// a glass box standing on a studio table rather than a flat underwater poster.
export const CAMERA_AZIMUTH = T.MathUtils.degToRad(20)
export const CAMERA_ELEVATION = T.MathUtils.degToRad(18)
const FRAME_HEIGHT = 14.9
const CAMERA_DISTANCE = (FRAME_HEIGHT / 2) / Math.tan(T.MathUtils.degToRad(CAMERA_FOV / 2))

export const TANK_Z_BACK = -4
export const TANK_Z_FRONT = 4

export const toWorldX = px => (px / AQUARIUM_WIDTH - 0.5) * WORLD_W
export const toWorldY = py => (0.5 - py / AQUARIUM_HEIGHT) * WORLD_H
export const toWorldLen = px => (px / AQUARIUM_HEIGHT) * WORLD_H

export const WATER_Y = toWorldY(WATERLINE_Y)
export const FLOOR_Y = toWorldY(TANK_BOTTOM)
export const LEFT_X = toWorldX(TANK_LEFT)
export const RIGHT_X = toWorldX(TANK_RIGHT)
export const TANK_W = RIGHT_X - LEFT_X
export const TANK_H = WATER_Y - FLOOR_Y
export const TANK_D = TANK_Z_FRONT - TANK_Z_BACK
export const TANK_Z_MID = (TANK_Z_BACK + TANK_Z_FRONT) / 2

export const CAMERA_TARGET = new T.Vector3(0, FLOOR_Y + TANK_H * 0.5, TANK_Z_MID)
export const CAMERA_POSITION = new T.Vector3(
  CAMERA_TARGET.x + CAMERA_DISTANCE * Math.cos(CAMERA_ELEVATION) * Math.sin(CAMERA_AZIMUTH),
  CAMERA_TARGET.y + CAMERA_DISTANCE * Math.sin(CAMERA_ELEVATION),
  CAMERA_TARGET.z + CAMERA_DISTANCE * Math.cos(CAMERA_ELEVATION) * Math.cos(CAMERA_AZIMUTH)
)

// Where each seafloor prop stands. Shared so a builder and the contact shadow under it
// can never drift apart, and so the floor layout is readable in one place.
export const PROP_ANCHORS = {
  outflowPipe: { x: -8.6, z: -2.3 },
  reefStones: { x: -4.55, z: -1.55 },
  pineapple: { x: 3.3, z: 1.9 },
  barracks: { x: 6.55, z: -0.45 }
}
