const dialog = document.querySelector(".compatibility-dialog");
const form = dialog.querySelector(".playlist-form");
const playlistUrl = form.elements.playlist;
const progressPanel = dialog.querySelector(".check-progress");
const progressLabel = dialog.querySelector("[data-progress-label]");
const progress = dialog.querySelector("progress");
const result = dialog.querySelector(".check-result");
const score = result.querySelector(".result-score");
const checkDuration = 5000;
let checkTimer = 0;
let progressFrame = 0;
let backdropPointerDown = false;

document.querySelector("[data-open-compatibility]").addEventListener("click", () => {
  form.hidden = false;
  progressPanel.hidden = true;
  result.hidden = true;
  progress.value = 0;
  dialog.showModal();
  playlistUrl.focus();
});

dialog.querySelector("[data-close-compatibility]").addEventListener("click", () => {
  dialog.close();
});

dialog.addEventListener("pointerdown", (event) => {
  backdropPointerDown = event.target === dialog;
});

dialog.addEventListener("click", (event) => {
  if (backdropPointerDown && event.target === dialog) {
    const bounds = dialog.getBoundingClientRect();
    const outside = event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom;
    if (outside) dialog.close();
  }
  backdropPointerDown = false;
});

dialog.addEventListener("close", () => {
  clearTimeout(checkTimer);
  cancelAnimationFrame(progressFrame);
  form.reset();
  playlistUrl.setCustomValidity("");
});

playlistUrl.addEventListener("input", () => playlistUrl.setCustomValidity(""));

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const url = new URL(playlistUrl.value);
  if (!["http:", "https:"].includes(url.protocol) || !url.hostname) {
    playlistUrl.setCustomValidity("Вставьте ссылку, которая начинается с https:// или http://.");
    playlistUrl.reportValidity();
    return;
  }

  form.hidden = true;
  progressPanel.hidden = false;
  progressLabel.focus({ preventScroll: true });

  const startedAt = performance.now();
  function updateProgress(now) {
    progress.value = Math.min(100, (now - startedAt) / checkDuration * 100);
    if (progress.value < 100) progressFrame = requestAnimationFrame(updateProgress);
  }

  progressFrame = requestAnimationFrame(updateProgress);
  checkTimer = setTimeout(() => {
    cancelAnimationFrame(progressFrame);
    progress.value = 100;
    progressPanel.hidden = true;
    result.hidden = false;
    score.focus({ preventScroll: true });
  }, checkDuration);
});

const timeline = document.querySelector("[data-carousel]");
const carouselScene = timeline.querySelector(".recommendations-scene");
const carouselWindow = timeline.querySelector(".recommendations-window");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const mobileLayout = matchMedia("(max-width: 899px)");
const featuresWindow = document.querySelector(".features-window");
const fullTurn = 2 * Math.PI;
let slides = [];
let orbit;
let stageWidth = 0;
let stageHeight = 0;
let travel = 0;
let stickyTop = 0;
let carouselFrame = 0;
let swipeStart;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const carouselOffset = () => stickyTop - timeline.getBoundingClientRect().top;

function renderCarousel() {
  carouselFrame = 0;
  if (!travel) return;

  const progress = clamp(carouselOffset() / travel, 0, 1);
  const rotation = (progress % 1) * fullTurn;

  for (const { element, angleAtRest, centerX, centerY, scale } of slides) {
    const angle = angleAtRest + rotation;
    const sideways = Math.sin(angle);
    const depth = 1 - Math.cos(angle);
    const x = orbit.frontX + orbit.sideX * sideways + orbit.backX * depth - centerX;
    const y = orbit.frontY + orbit.sideY * sideways + orbit.backY * depth - centerY;
    const z = -orbit.radiusZ * depth;
    const tilt = -45 * sideways;
    const fittedScale = scale * (1 - z / (2 * orbit.perspective));
    const transform = `translate3d(${x}px, ${y}px, ${z}px) rotateY(${tilt}deg) scale(${fittedScale})`;

    element.style.setProperty("--card-transform", transform);
    element.style.setProperty("--card-opacity", 1 - 0.2 * depth);
    element.style.setProperty("--card-layer", Math.round(2 * orbit.radiusZ + z));
  }
}

function measureOrbit(perspective) {
  const radiusZ = Math.min(stageWidth * 0.24, stageHeight * 0.48);
  const tallestCard = Math.max(...slides.map(({ element }) => element.offsetHeight));
  const verticalFit = Math.min(1, stageHeight / tallestCard);
  const midX = stageWidth / 2;
  const midY = stageHeight / 2;
  const middle = Math.floor(slides.length / 2);

  // Fit one ellipse through the designed centres of the three neighbouring cards.
  const [left, front, right] = slides.slice(middle - 1, middle + 2).map((slide) => {
    const unproject = 1 + radiusZ * (1 - Math.cos(slide.angleAtRest)) / perspective;
    return {
      x: midX + (slide.centerX - midX) * unproject,
      y: midY + (slide.centerY * verticalFit - midY) * unproject,
    };
  });
  const angleBetweenCards = fullTurn / slides.length;
  const sideSpan = 2 * Math.sin(angleBetweenCards);
  const depthSpan = 2 * (1 - Math.cos(angleBetweenCards));

  return {
    perspective, radiusZ, frontX: front.x, frontY: front.y,
    sideX: (right.x - left.x) / sideSpan,
    sideY: (right.y - left.y) / sideSpan,
    backX: (right.x + left.x - 2 * front.x) / depthSpan,
    backY: (right.y + left.y - 2 * front.y) / depthSpan,
  };
}

function measureCarousel() {
  const variant = mobileLayout.matches ? "mobile" : "desktop";
  const layout = timeline.querySelector(`.recommendation-layout--${variant}`);
  const elements = [...layout.querySelectorAll(".recommendation-card")];
  const scrollDriven = !reducedMotion.matches && elements.length >= 3;
  timeline.classList.toggle("is-scroll-driven", scrollDriven);

  if (!scrollDriven) {
    travel = 0;
    timeline.style.removeProperty("--carousel-travel");
    return;
  }

  const viewportHeight = document.documentElement.clientHeight;
  stageWidth = carouselWindow.clientWidth;
  stageHeight = carouselWindow.clientHeight;
  const middle = Math.floor(elements.length / 2);
  const angleBetweenCards = fullTurn / elements.length;
  slides = elements.map((element) => ({
    element,
    index: Number(element.style.getPropertyValue("--slide-index")),
    centerX: element.offsetLeft,
    centerY: element.offsetTop + element.offsetHeight / 2,
    scale: Math.min(1, stageWidth * 0.92 / element.offsetWidth, stageHeight * 0.94 / element.offsetHeight),
  })).sort((a, b) => a.index - b.index);
  slides.forEach((slide, index) => {
    slide.angleAtRest = (index - middle) * angleBetweenCards;
  });
  orbit = measureOrbit(Number.parseFloat(getComputedStyle(layout).perspective));
  const freeHeight = viewportHeight - carouselScene.offsetHeight;
  stickyTop = Math.min(freeHeight, freeHeight / 2);
  travel = clamp(viewportHeight * 0.62, 260, 530) * slides.length;
  timeline.style.setProperty("--carousel-top", `${stickyTop}px`);
  timeline.style.setProperty("--carousel-travel", `${travel}px`);
  renderCarousel();
}

function stepCarousel(direction, behavior = "auto") {
  if (!travel) return;
  const elapsed = carouselOffset();
  const distancePerCard = travel / slides.length;
  const current = clamp(elapsed / distancePerCard, 0, slides.length);
  const next = direction > 0 ? Math.floor(current + 0.005) + 1 : Math.ceil(current - 0.005) - 1;
  const target = clamp(next, 0, slides.length) * distancePerCard;
  window.scrollTo({ top: window.scrollY - elapsed + target, behavior });
}

function configureFeatures() {
  if (mobileLayout.matches) {
    featuresWindow.setAttribute("tabindex", "0");
    featuresWindow.setAttribute("role", "region");
    featuresWindow.setAttribute("aria-label", "Возможности сервиса");
    featuresWindow.scrollLeft = featuresWindow.clientWidth * 46 / 320;
  } else {
    featuresWindow.removeAttribute("tabindex");
    featuresWindow.removeAttribute("role");
    featuresWindow.removeAttribute("aria-label");
  }
}

window.addEventListener("scroll", () => {
  if (travel && !carouselFrame) carouselFrame = requestAnimationFrame(renderCarousel);
}, { passive: true });

window.addEventListener("resize", measureCarousel);
reducedMotion.addEventListener("change", measureCarousel);
mobileLayout.addEventListener("change", configureFeatures);

carouselWindow.addEventListener("keydown", (event) => {
  if (!travel || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  stepCarousel(event.key === "ArrowRight" ? 1 : -1);
});

carouselWindow.addEventListener("wheel", (event) => {
  if (!travel || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
  const elapsed = carouselOffset();
  if (elapsed < 0 || elapsed > travel || !event.cancelable) return;
  event.preventDefault();
  const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stageWidth : 1;
  window.scrollBy({ top: event.deltaX * multiplier });
}, { passive: false });

carouselWindow.addEventListener("pointerdown", (event) => {
  const elapsed = carouselOffset();
  if (!travel || elapsed < 0 || elapsed > travel || event.pointerType !== "touch" || !event.isPrimary) return;
  swipeStart = { x: event.clientX, y: event.clientY };
});

carouselWindow.addEventListener("pointerup", (event) => {
  if (!swipeStart || !event.isPrimary) return;
  const x = event.clientX - swipeStart.x;
  const y = event.clientY - swipeStart.y;
  swipeStart = undefined;
  if (Math.abs(x) > Math.max(40, Math.abs(y))) stepCarousel(x < 0 ? 1 : -1, "smooth");
});

carouselWindow.addEventListener("pointercancel", () => { swipeStart = undefined; });

measureCarousel();
document.fonts.ready.then(measureCarousel);
configureFeatures();
