/* js/managers/index.js — barrel: the eleven shared managers, one import.
   ------------------------------------------------------------------
   The single system (spec §4.3). Every room uses these managers;
   no room, hall, or fallback builds a second one.

   | Manager | File | Single responsibility |
   | WorldManager | world-manager.js | world/scene lifecycle, room mounting, disposal, drive-iframe coordination |
   | RoomManager | room-manager.js | room lifecycle (enter/exit, one active room, return placement) |
   | CharacterController | ../../collision.js | the man: movement resolved against a CollisionWorld (radius 0.35 m) |
   | CollisionWorld | ../../collision.js | all collision (analytic circle-vs-segment/box/arc solver) |
   | DoorController | door-controller.js | door state machine + doorway passage |
   | CameraManager | camera-manager.js | camera views, 3.8 m clamp, keepManInFrame, per-room framing |
   | InputManager | input-manager.js | one input model (mouse-follow, WASD, touch-drag, click-to-walk, keyboard door-select, reduced motion) |
   | InteractionManager | interaction-manager.js | object interaction (workstation states, hover, panel on use) |
   | AssetManager | asset-manager.js | asset loading (lazy HDRI/rooms, disposal, failure message + retry) |
   | AudioManager | audio-manager.js | all sound (no autoplay; real play/pause state; drive-pause contract) |
   | DataManager | data-manager.js | the JSON source of truth (one read path) |

   CharacterController + CollisionWorld live in ../../collision.js (the
   Phase 1 analytic solver — see PHYSICS-DECISION.md for the
   Rapier-vs-analytic justification). They are re-exported here so
   callers import everything from this barrel.

   NOTE for app.js: do NOT import this barrel from app.js. It pulls
   in camera-manager.js, which imports three.js — and app.js loads on
   every page load including the no-WebGL CSS-fallback path, where
   the 3D engine must never load. app.js imports data-manager.js and
   audio-manager.js directly (neither imports three.js).
   ------------------------------------------------------------------ */

export { CollisionWorld, CharacterController } from '../../collision.js';
export { WorldManager } from './world-manager.js';
export { RoomManager } from './room-manager.js';
export { DoorController, DoorState } from './door-controller.js';
export { CameraManager, CameraView, CAM_MIN_DIST, ROOM_FRAMING } from './camera-manager.js';
export { InputManager, inputManager } from './input-manager.js';
export { InteractionManager, WorkstationState } from './interaction-manager.js';
export { AssetManager } from './asset-manager.js';
export { AudioManager } from './audio-manager.js';
export { DataManager, dataManager } from './data-manager.js';
