// Mouse and keyboard input, translated into tool actions on the canvas.
// The canvas is scaled to the window, so every pointer position is mapped back into
// the 1280x720 logical field before the game sees it.
import { FIELD, TOOLS } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_TOGGLE_TEST = 2;
export const ACTION_CLEAR = 4;

export function createInput(canvas, callbacks) {
  let tool = 'beam';
  let dragging = false;
  let dragStart = null;
  let dragCurrent = null;
  let grabParticle = null;
  let keys = new Set();
  let actions = 0;

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = FIELD.width / rect.width;
    const scaleY = FIELD.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  function onDown(event) {
    event.preventDefault();
    callbacks.onPointerDown?.(toField(event), tool);
    if (tool === 'beam' || tool === 'plank' || tool === 'spring' || tool === 'rope') {
      dragging = true;
      dragStart = toField(event);
      dragCurrent = dragStart;
    } else if (tool === 'grab') {
      grabParticle = callbacks.onGrabStart?.(toField(event)) ?? null;
      dragging = !!grabParticle;
    }
    dragCurrent = toField(event);
  }

  function onMove(event) {
    const pos = toField(event);
    dragCurrent = pos;
    if (dragging && grabParticle) callbacks.onGrabMove?.(pos);
    callbacks.onHover?.(pos, tool);
  }

  function onUp(event) {
    const pos = toField(event);
    if (dragging && dragStart && (tool === 'beam' || tool === 'plank' || tool === 'spring' || tool === 'rope')) {
      callbacks.onDragPlace?.(tool, dragStart, pos);
    } else if (tool === 'grab' && grabParticle) {
      callbacks.onGrabEnd?.();
    }
    dragging = false;
    dragStart = null;
    grabParticle = null;
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.key.toLowerCase());
    if (event.key === ' ') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.key.toLowerCase() === 't') {
      actions |= ACTION_TOGGLE_TEST;
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      actions |= ACTION_CLEAR;
    } else if (event.key === 'Escape') {
      callbacks.onEscape?.();
    }
    const idx = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].indexOf(event.key);
    if (idx >= 0 && idx < TOOLS.length) callbacks.onToolSelect?.(TOOLS[idx]);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));

  return {
    get tool() { return tool; },
    setTool(t) { tool = t; },
    isDragging() { return dragging; },
    dragStart() { return dragStart; },
    dragCurrent() { return dragCurrent; },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
  };
}
