(() => {
  "use strict";

  const DEFAULT_SITE_CONFIG = {
    title: "主題介紹網站",
    subtitle: "透過分類與搜尋，快速探索你感興趣的內容。",
    themeColor: "#5b6b8c",
    categories: ["全部"]
  };

  const siteConfig = typeof SITE_CONFIG !== "undefined" && SITE_CONFIG && typeof SITE_CONFIG === "object"
    ? SITE_CONFIG
    : DEFAULT_SITE_CONFIG;
  const rawCategories = Array.isArray(siteConfig.categories)
    ? siteConfig.categories.filter((category) => typeof category === "string" && category.trim() !== "")
    : [];
  const categories = ["全部", ...new Set(rawCategories.map((category) => category.trim()).filter((category) => category !== "全部"))];
  const categorySet = new Set(categories);
  const rawItems = typeof ITEMS_DATA !== "undefined" && Array.isArray(ITEMS_DATA) ? ITEMS_DATA : [];

  const elements = {
    siteTitle: document.getElementById("site-title"),
    siteSubtitle: document.getElementById("site-subtitle"),
    categoryList: document.getElementById("category-list"),
    searchInput: document.getElementById("search-input"),
    resetButton: document.getElementById("reset-button"),
    emptyResetButton: document.getElementById("empty-reset-button"),
    resultsCount: document.getElementById("results-count"),
    cardGrid: document.getElementById("card-grid"),
    emptyState: document.getElementById("empty-state"),
    modal: document.getElementById("detail-modal"),
    modalDialog: document.getElementById("modal-dialog"),
    modalClose: document.getElementById("modal-close"),
    modalBackdrop: document.getElementById("modal-backdrop"),
    modalVisual: document.getElementById("modal-visual"),
    modalCategory: document.getElementById("modal-category"),
    modalTitle: document.getElementById("modal-title"),
    modalSummary: document.getElementById("modal-summary"),
    modalBody: document.getElementById("modal-body")
  };

  let activeCategory = "全部";
  let searchKeyword = "";
  let lastFocusedElement = null;
  let activeItems = [];

  function setText(element, value) {
    if (element) {
      element.textContent = value;
    }
  }

  function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function normalizeItem(rawItem, index, seenIds) {
    if (!isPlainObject(rawItem)) {
      console.warn(`[資料檢查] 第 ${index + 1} 筆資料不是有效物件，已略過。`);
      return null;
    }

    const id = typeof rawItem.id === "string" ? rawItem.id.trim() : "";
    const title = typeof rawItem.title === "string" ? rawItem.title.trim() : "";
    const category = typeof rawItem.category === "string" ? rawItem.category.trim() : "";
    const summary = typeof rawItem.summary === "string" ? rawItem.summary.trim() : "";

    if (!id || !title || !category || !summary) {
      console.warn(`[資料檢查] 第 ${index + 1} 筆資料缺少 id、title、category 或 summary，已略過。`);
      return null;
    }

    if (seenIds.has(id)) {
      console.warn(`[資料檢查] 發現重複 id「${id}」，重複資料已略過。`);
      return null;
    }
    seenIds.add(id);

    if (!categorySet.has(category) || category === "全部") {
      console.warn(`[資料檢查] 條目「${title}」的分類「${category}」未定義於 SITE_CONFIG.categories，已略過。`);
      return null;
    }

    const summaryLength = Array.from(summary).length;
    if (summaryLength < 30 || summaryLength > 50) {
      console.warn(`[資料檢查] 條目「${title}」的 summary 長度為 ${summaryLength} 字元，請調整至 30～50 字元。`);
    }

    const tags = Array.isArray(rawItem.tags)
      ? rawItem.tags.filter((tag) => typeof tag === "string" && tag.trim() !== "").map((tag) => tag.trim())
      : [];
    const details = Array.isArray(rawItem.details)
      ? rawItem.details.filter((detail) => typeof detail === "string" && detail.trim() !== "").map((detail) => detail.trim())
      : [];
    const image = typeof rawItem.image === "string" ? rawItem.image.trim() : "";
    const specs = isPlainObject(rawItem.specs) ? rawItem.specs : {};
    const links = Array.isArray(rawItem.links)
      ? rawItem.links.filter((link) => isPlainObject(link)
        && typeof link.label === "string"
        && link.label.trim() !== ""
        && typeof link.url === "string"
        && isSafeExternalUrl(link.url))
        .map((link) => ({ label: link.label.trim(), url: link.url.trim() }))
      : [];

    if (!Array.isArray(rawItem.tags) || !Array.isArray(rawItem.details)) {
      console.warn(`[資料檢查] 條目「${title}」的 tags 或 details 格式不正確，缺少的內容已使用空陣列處理。`);
    }
    if (typeof rawItem.image !== "string" || image === "") {
      // 空字串代表使用 CSS 預設佔位圖，不會產生破圖。
    }

    return { id, title, category, summary, image, tags, details, specs, links };
  }

  function isSafeExternalUrl(value) {
    try {
      const parsedUrl = new URL(value.trim());
      return parsedUrl.protocol === "https:" || parsedUrl.protocol === "http:";
    } catch (error) {
      return false;
    }
  }

  function createElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) {
      element.className = className;
    }
    if (typeof text === "string") {
      element.textContent = text;
    }
    return element;
  }

  function createPlaceholder() {
    const placeholder = createElement("div", "media-placeholder");
    placeholder.setAttribute("aria-label", "無圖片，顯示預設佔位圖");

    const largeShape = createElement("span", "media-placeholder__shape media-placeholder__shape--large");
    largeShape.setAttribute("aria-hidden", "true");
    const smallShape = createElement("span", "media-placeholder__shape media-placeholder__shape--small");
    smallShape.setAttribute("aria-hidden", "true");
    const label = createElement("span", "media-placeholder__label", "VISUAL PREVIEW");

    placeholder.append(largeShape, smallShape, label);
    return placeholder;
  }

  function createMedia(imagePath, title) {
    const media = createElement("div", "media-frame");
    const safePath = typeof imagePath === "string" ? imagePath.trim() : "";
    const hasUnsafeScheme = /^[a-z][a-z\d+.-]*:/i.test(safePath) || safePath.startsWith("//");

    if (!safePath || hasUnsafeScheme) {
      media.appendChild(createPlaceholder());
      return media;
    }

    const image = document.createElement("img");
    image.src = safePath;
    image.alt = title;
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => {
      media.replaceChildren(createPlaceholder());
    }, { once: true });
    media.appendChild(image);
    return media;
  }

  function renderSiteConfig() {
    const title = typeof siteConfig.title === "string" && siteConfig.title.trim()
      ? siteConfig.title.trim()
      : DEFAULT_SITE_CONFIG.title;
    const subtitle = typeof siteConfig.subtitle === "string" && siteConfig.subtitle.trim()
      ? siteConfig.subtitle.trim()
      : DEFAULT_SITE_CONFIG.subtitle;
    const themeColor = typeof siteConfig.themeColor === "string" && /^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/.test(siteConfig.themeColor)
      ? siteConfig.themeColor
      : DEFAULT_SITE_CONFIG.themeColor;

    setText(elements.siteTitle, title);
    setText(elements.siteSubtitle, subtitle);
    document.title = title;
    document.documentElement.style.setProperty("--primary-color", themeColor);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", themeColor);
    }
  }

  function prepareItems() {
    const seenIds = new Set();
    activeItems = rawItems
      .map((item, index) => normalizeItem(item, index, seenIds))
      .filter((item) => item !== null);
  }

  function renderCategoryPills() {
    const fragment = document.createDocumentFragment();

    categories.forEach((category) => {
      const button = createElement("button", "category-pill", category);
      button.type = "button";
      button.dataset.category = category;
      button.setAttribute("aria-pressed", String(category === activeCategory));
      if (category === activeCategory) {
        button.classList.add("is-active");
      }
      button.addEventListener("click", () => {
        activeCategory = category;
        renderCategoryPills();
        renderCards();
      });
      fragment.appendChild(button);
    });

    elements.categoryList.replaceChildren(fragment);
  }

  function createTagList(tags) {
    const tagList = createElement("ul", "tag-list");
    tagList.setAttribute("aria-label", "關鍵字");

    tags.forEach((tag) => {
      tagList.appendChild(createElement("li", "tag-list__item", `#${tag}`));
    });

    return tagList;
  }

  function createCard(item) {
    const article = createElement("article", "item-card");
    const trigger = createElement("button", "item-card__trigger");
    trigger.type = "button";
    trigger.setAttribute("aria-label", `查看「${item.title}」的詳細介紹`);

    const content = createElement("div", "item-card__content");
    const category = createElement("span", "item-category", item.category);
    const title = createElement("h3", "item-card__title", item.title);
    const summary = createElement("p", "item-card__summary", item.summary);

    content.append(category, title, summary);
    if (item.tags.length > 0) {
      content.appendChild(createTagList(item.tags));
    }

    trigger.append(createMedia(item.image, item.title), content);
    trigger.addEventListener("click", () => openModal(item));
    article.appendChild(trigger);
    return article;
  }

  function getFilteredItems() {
    const normalizedKeyword = searchKeyword.trim().toLocaleLowerCase();

    return activeItems.filter((item) => {
      const matchesCategory = activeCategory === "全部" || item.category === activeCategory;
      const searchableText = [item.title, item.summary, ...item.tags].join(" ").toLocaleLowerCase();
      const matchesKeyword = normalizedKeyword === "" || searchableText.includes(normalizedKeyword);
      return matchesCategory && matchesKeyword;
    });
  }

  function renderCards() {
    const filteredItems = getFilteredItems();
    const fragment = document.createDocumentFragment();

    filteredItems.forEach((item) => fragment.appendChild(createCard(item)));
    elements.cardGrid.replaceChildren(fragment);
    elements.emptyState.hidden = filteredItems.length !== 0;
    setText(elements.resultsCount, `共找到 ${filteredItems.length} 筆內容`);
  }

  function createDetailSection(title) {
    const section = createElement("section", "detail-section");
    section.appendChild(createElement("h3", "detail-section__title", title));
    return section;
  }

  function renderModalBody(item) {
    const fragment = document.createDocumentFragment();

    if (item.details.length > 0) {
      const detailsSection = createDetailSection("詳細介紹");
      item.details.forEach((paragraph) => {
        detailsSection.appendChild(createElement("p", "detail-paragraph", paragraph));
      });
      fragment.appendChild(detailsSection);
    }

    const specEntries = Object.entries(item.specs)
      .filter(([key, value]) => typeof key === "string" && key.trim() !== "" && value !== null && value !== undefined);
    if (specEntries.length > 0) {
      const specsSection = createDetailSection("規格資訊");
      const table = createElement("table", "spec-table");
      const tableBody = document.createElement("tbody");

      specEntries.forEach(([key, value]) => {
        const row = document.createElement("tr");
        const heading = createElement("th", "", key);
        heading.scope = "row";
        const cell = createElement("td", "", String(value));
        row.append(heading, cell);
        tableBody.appendChild(row);
      });

      table.appendChild(tableBody);
      specsSection.appendChild(table);
      fragment.appendChild(specsSection);
    }

    if (item.links.length > 0) {
      const linksSection = createDetailSection("延伸連結");
      const linksContainer = createElement("div", "detail-links");

      item.links.forEach((link) => {
        const anchor = createElement("a", "detail-link", link.label);
        anchor.href = link.url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.appendChild(createElement("span", "", "↗"));
        linksContainer.appendChild(anchor);
      });

      linksSection.appendChild(linksContainer);
      fragment.appendChild(linksSection);
    }

    elements.modalBody.replaceChildren(fragment);
  }

  function openModal(item) {
    lastFocusedElement = document.activeElement;
    setText(elements.modalCategory, item.category);
    setText(elements.modalTitle, item.title);
    setText(elements.modalSummary, item.summary);
    elements.modalVisual.replaceChildren(createMedia(item.image, item.title));
    renderModalBody(item);

    elements.modal.hidden = false;
    elements.modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    elements.modalDialog.focus();
  }

  function closeModal() {
    if (elements.modal.hidden) {
      return;
    }

    elements.modal.hidden = true;
    elements.modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";

    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus();
    }
  }

  function resetFilters() {
    activeCategory = "全部";
    searchKeyword = "";
    elements.searchInput.value = "";
    renderCategoryPills();
    renderCards();
  }

  function handleModalKeydown(event) {
    if (elements.modal.hidden) {
      return;
    }

    if (event.key === "Escape") {
      closeModal();
      return;
    }

    if (event.key === "Tab") {
      const focusableElements = Array.from(elements.modalDialog.querySelectorAll(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter((element) => !element.hidden);
      if (focusableElements.length === 0) {
        event.preventDefault();
        elements.modalDialog.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }
  }

  function bindEvents() {
    elements.searchInput.addEventListener("input", (event) => {
      searchKeyword = event.target.value;
      renderCards();
    });

    elements.resetButton.addEventListener("click", resetFilters);
    elements.emptyResetButton.addEventListener("click", resetFilters);
    elements.modalClose.addEventListener("click", closeModal);
    elements.modalBackdrop.addEventListener("click", closeModal);
    document.addEventListener("keydown", handleModalKeydown);
  }

  function initialize() {
    renderSiteConfig();
    prepareItems();
    renderCategoryPills();
    bindEvents();
    renderCards();
  }

  initialize();
})();
