document.addEventListener("DOMContentLoaded", async () => {
  const main = document.querySelector("main");
  if (!main) {
    return;
  }

  const loadGrid = async () => {
    if (!main) {
      return;
    }

    let imagesMap = new Map();

    try {
      const response = await fetch("/api/images");
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const images = await response.json();
      if (!Array.isArray(images)) {
        throw new TypeError("Expected an array of images");
      }

      imagesMap = new Map(images.map((image) => [image.id, image]));
    } catch (error) {
      console.error("Failed to load /api/images:", error);
    }

    main.replaceChildren();

    for (let y = -4; y <= 4; y++) {
      for (let x = -4; x <= 4; x++) {
        const image = document.createElement("div");
        image.className = "image";
        image.dataset.coord = `${x},${y}`;

        const existing = imagesMap.get(`${x},${y}`);
        if (existing?.fileUrl) {
          const img = document.createElement("img");
          img.src = existing.fileUrl;
          image.append(img);
        } else {
          const p = document.createElement("p");
          p.textContent = `(${x}, ${y})`;
          image.append(p);
        }

        image.style.transform = `translate(calc(-50% + ${
          x * 100
        }%), calc(-50% + ${y * 100}%))`;
        main.append(image);
      }
    }
  };

  await loadGrid();

  let x = (innerWidth - main.offsetWidth) / 2;
  let y = (innerHeight - main.offsetHeight) / 2;
  let lastX = 0;
  let lastY = 0;

  main.style.transform = `translate(${x}px, ${y}px)`;

  main.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !e.isPrimary) {
      return;
    }

    main.setPointerCapture(e.pointerId);
    lastX = e.clientX;
    lastY = e.clientY;
  });

  main.addEventListener("pointermove", (e) => {
    if (!main.hasPointerCapture(e.pointerId)) {
      return;
    }

    x += e.clientX - lastX;
    y += e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    main.style.transform = `translate(${x}px, ${y}px)`;
  });

  main.addEventListener("dragstart", (e) => {
    e.preventDefault();
  });

  /**
   * @template {Element} T
   * @param {string} selector
   * @param {new (...args: any[]) => T} type
   * @returns {T}
   */
  const getElement = (selector, type) => {
    const element = document.querySelector(selector);
    if (!(element instanceof type)) {
      throw new Error(`Expected ${type.name} for selector "${selector}"`);
    }
    return element;
  };

  const popup = getElement("#popup", HTMLElement);
  const popupTitle = getElement("#popup-title", HTMLParagraphElement);
  const popupForm = getElement("#popup form", HTMLFormElement);
  const popupFile = getElement("#image-form-file", HTMLInputElement);
  const popupSubmit = getElement("#popup-submit", HTMLInputElement);
  const popupCancel = getElement("#popup-cancel", HTMLButtonElement);
  const popupStatus = getElement("#popup-status", HTMLParagraphElement);

  /** @type {string | null} */
  let selectedCoord = null;

  /** @type {number | null} */
  let downX = null;

  /** @type {number | null} */
  let downY = null;

  /** @type {HTMLDivElement | null} */
  let downImage = null;

  const closePopup = () => {
    popup.hidden = true;
    popupForm.reset();
    popupStatus.hidden = true;
    popupStatus.textContent = "";
  };

  popupForm.reset();

  main.addEventListener("pointerdown", (e) => {
    downX = e.clientX;
    downY = e.clientY;
    downImage =
      e.target instanceof Element
        ? /** @type {HTMLDivElement | null} */ (e.target.closest(".image"))
        : null;
  });

  main.addEventListener("click", (e) => {
    const tile = downImage;
    const moved =
      downX === null || downY === null
        ? Infinity
        : Math.hypot(e.clientX - downX, e.clientY - downY);
    downX = null;
    downY = null;
    downImage = null;

    const coord = tile?.dataset.coord;
    if (!tile || !coord || moved > 6) {
      return;
    }

    selectedCoord = coord;
    const [x, y] = coord.split(",");
    popupTitle.textContent = `Image (${x}, ${y})`;
    popupStatus.hidden = true;
    popupStatus.textContent = "";
    popup.hidden = false;
  });

  popupCancel.addEventListener("click", (e) => {
    e.preventDefault();
    closePopup();
  });

  popupForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const file = popupFile.files?.[0];
    if (!file) {
      popupStatus.textContent = "Please choose a file";
      popupStatus.hidden = false;
      return;
    }

    if (!selectedCoord) {
      return;
    }

    const formData = new FormData();
    formData.set("id", selectedCoord);
    formData.set("file", file);

    popupSubmit.disabled = true;
    popupCancel.disabled = true;

    try {
      const response = await fetch("/api/images", {
        method: "POST",
        body: formData,
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        popupStatus.textContent =
          data?.error ?? `Upload failed (HTTP ${response.status})`;
        popupStatus.hidden = false;
        return;
      }

      closePopup();
      await loadGrid();
    } catch (error) {
      console.error("Failed to upload image:", error);
      popupStatus.textContent = "Upload failed sorry";
      popupStatus.hidden = false;
    } finally {
      popupSubmit.disabled = false;
      popupCancel.disabled = false;
    }
  });
});
