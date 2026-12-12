export interface PlayInputState {
  moveStick: { x: number; y: number };
  cameraStick: { x: number; y: number };
  sprintEnabled: boolean;
  shiftSprintHeld: boolean;
  jumpQueued: boolean;
  characterPos: { x: number; y: number; z: number };
  characterYaw: number;
  velocityY: number;
  isGrounded: boolean;
  currentSpeed: number;
  isSprintingNow: boolean;
  cameraYaw: number;
  cameraPitch: number;
}

export const playInput: PlayInputState = {
  moveStick: { x: 0, y: 0 },
  cameraStick: { x: 0, y: 0 },
  sprintEnabled: false,
  shiftSprintHeld: false,
  jumpQueued: false,
  characterPos: { x: 0, y: 0, z: 0 },
  characterYaw: 0,
  velocityY: 0,
  isGrounded: true,
  currentSpeed: 0,
  isSprintingNow: false,
  cameraYaw: 0,
  cameraPitch: 0.24,
};

export function resetPlayInputState() {
  playInput.moveStick.x = 0;
  playInput.moveStick.y = 0;
  playInput.cameraStick.x = 0;
  playInput.cameraStick.y = 0;
  playInput.sprintEnabled = false;
  playInput.shiftSprintHeld = false;
  playInput.jumpQueued = false;
  playInput.characterPos.x = 0;
  playInput.characterPos.y = 0;
  playInput.characterPos.z = 0;
  playInput.characterYaw = 0;
  playInput.velocityY = 0;
  playInput.isGrounded = true;
  playInput.currentSpeed = 0;
  playInput.isSprintingNow = false;
  playInput.cameraYaw = 0;
  playInput.cameraPitch = 0.24;
}

export function formatKeyCodeLabel(code: string): string {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  switch (code) {
    case 'Space':
      return 'Space';
    case 'ShiftLeft':
    case 'ShiftRight':
      return 'Shift';
    case 'ControlLeft':
    case 'ControlRight':
      return 'Ctrl';
    case 'AltLeft':
    case 'AltRight':
      return 'Alt';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    case 'Enter':
      return 'Enter';
    default:
      return code.slice(0, 6);
  }
}
