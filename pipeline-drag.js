let dragSession;
let suppressDragClick = false;

main.addEventListener("pointerdown", (event) => {
  const card = event.target.closest(".board .deal");
  if (dragSession || !card || !event.isPrimary || event.button !== 0) return;
  if (event.pointerType === "touch" && !event.target.closest(".drag-handle"))
    return;

  const bounds = card.getBoundingClientRect();
  dragSession = {
    card,
    board: card.closest(".board"),
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    offsetX: event.clientX - bounds.left,
    offsetY: event.clientY - bounds.top,
    width: bounds.width,
  };
});

window.addEventListener(
  "pointermove",
  (event) => {
    if (dragSession?.pointerId !== event.pointerId) return;
    const drag = dragSession;

    if (!drag.preview) {
      const distance = Math.hypot(
        event.clientX - drag.startX,
        event.clientY - drag.startY,
      );
      if (distance < 6 || !drag.card.isConnected) return;
      drag.card.setPointerCapture(event.pointerId);
      drag.preview = drag.card.cloneNode(true);
      drag.preview.classList.add("drag-preview");
      drag.preview.tabIndex = -1;
      drag.preview.setAttribute("aria-hidden", "true");
      drag.preview.style.width = `${drag.width}px`;
      document.body.append(drag.preview);
      drag.card.classList.add("drag-source");
    }

    event.preventDefault();
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.preview.style.left = `${drag.x - drag.offsetX}px`;
    drag.preview.style.top = `${drag.y - drag.offsetY}px`;
    if (!drag.frame) updateDropTarget();
  },
  { passive: false },
);

function updateDropTarget() {
  const drag = dragSession;
  const bounds = drag.board.getBoundingClientRect();
  const edge = 32;
  if (drag.y >= bounds.top && drag.y <= bounds.bottom) {
    if (drag.x >= bounds.left && drag.x < bounds.left + edge)
      drag.board.scrollLeft -= 12;
    if (drag.x <= bounds.right && drag.x > bounds.right - edge)
      drag.board.scrollLeft += 12;
  }

  const target = dropLaneAt(drag.board, drag.x, drag.y);
  if (target !== drag.target) {
    drag.target?.classList.remove("drop-target");
    target?.classList.add("drop-target");
    drag.target = target;
  }
  drag.frame = requestAnimationFrame(updateDropTarget);
}

function dropLaneAt(board, x, y) {
  const lane = document.elementFromPoint(x, y)?.closest("[data-stage]");
  return lane?.parentElement === board ? lane : null;
}

function endDealDrag(release) {
  const drag = dragSession;
  dragSession = null;
  if (!drag?.preview) return;
  const destination =
    release && dropLaneAt(drag.board, release.clientX, release.clientY);
  cancelAnimationFrame(drag.frame);
  drag.preview.remove();
  drag.card.classList.remove("drag-source");
  drag.target?.classList.remove("drop-target");
  if (drag.card.hasPointerCapture(drag.pointerId)) {
    drag.card.releasePointerCapture(drag.pointerId);
  }
  suppressDragClick = true;
  setTimeout(() => {
    suppressDragClick = false;
  }, 0);
  if (!destination) return;

  const scrollLeft = drag.board.scrollLeft;
  if (!moveDeal(drag.card.dataset.key, Number(destination.dataset.stage)))
    return;
  const board = main.querySelector(".board");
  if (!board) return;
  board.scrollLeft = scrollLeft;
  const card = Array.from(board.querySelectorAll(".deal")).find(
    (item) => item.dataset.key === drag.card.dataset.key,
  );
  (card ?? board).focus({ preventScroll: true });
}

window.addEventListener("pointerup", (event) => {
  if (dragSession?.pointerId === event.pointerId) endDealDrag(event);
});
window.addEventListener("pointercancel", (event) => {
  if (dragSession?.pointerId === event.pointerId) endDealDrag();
});
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && dragSession?.preview) endDealDrag();
});
window.addEventListener("blur", () => endDealDrag());
window.addEventListener("hashchange", () => endDealDrag());
document.addEventListener(
  "click",
  (event) => {
    if (!suppressDragClick) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },
  true,
);
