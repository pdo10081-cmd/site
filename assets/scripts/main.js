// ---------- Константи ----------

const CART_STORAGE_KEY = "techshop_cart";
const FAVORITES_STORAGE_KEY = "techshop_favorites";
const THEME_STORAGE_KEY = "techshop_theme";
const DRAFT_ORDER_KEY = "techshop_order_draft";

const PROMO_CODES = { SALE10: 10 };

const REGEX_ORDER = {
  phone: /^\+?380\d{9}$/,
  email: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
};

// ===================== ЛР №17: стан каталогу =====================

// Значення за замовчуванням. Object.freeze() захищає їх від мутації
const CATALOG_DEFAULTS = Object.freeze({
  q: "",
  category: "all",
  sort: "default",
  page: 1,
});

// Білий список допустимих значень сортування
const ALLOWED_SORTS = ["default", "price_asc", "price_desc", "title_asc", "rating_desc"];

const PRODUCTS_PER_PAGE = 6;
const MAX_QUERY_LENGTH = 50;

// Єдиний об'єкт стану каталогу (let, бо скидання присвоює новий об'єкт)
let catalogState = { ...CATALOG_DEFAULTS };

// ---------- Елементи сторінки ----------

const loader = document.getElementById("loader");
const container = document.getElementById("products-container");
const cartButton = document.querySelector(".btn-cart");
const cartCounter = document.querySelector(".cart-counter");
const cartOverlay = document.getElementById("cartOverlay");
const closeBtn = document.getElementById("closeCartBtn");
const cartItemsContainer = document.getElementById("cartItemsContainer");
const totalSumEl = document.getElementById("cartTotalSum");
const favoritesZone = document.getElementById("favoritesZone");
const orderForm = document.getElementById("checkoutOrderForm");
const orderPromoInput = document.getElementById("orderPromo");
const themeToggleBtn = document.getElementById("themeToggleBtn");

// Елементи панелі керування каталогом (ЛР №17)
const searchInput = document.getElementById("searchInput");
const categorySelect = document.getElementById("categorySelect");
const sortSelect = document.getElementById("sortSelect");
const resetFiltersBtn = document.getElementById("resetFiltersBtn");
const shareLinkBtn = document.getElementById("shareLinkBtn");
const paginationContainer = document.getElementById("pagination");
const catalogInfo = document.getElementById("catalogInfo");

// ---------- Стан ----------

let globalStoreProducts = [];
let cart = loadCartFromStorage();
let favoriteProductIds = loadFavoritesFromStorage();

// ---------- Безпека ----------

// Екранує символи, щоб дані з API та URL не могли виконати HTML/JS (XSS)
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ---------- Web Storage: кошик ----------

function loadCartFromStorage() {
  const rawData = localStorage.getItem(CART_STORAGE_KEY);
  if (!rawData) return [];

  try {
    const parsed = JSON.parse(rawData);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("Помилка парсингу кошика:", error);
    localStorage.removeItem(CART_STORAGE_KEY);
    return [];
  }
}

function saveCartToStorage() {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch (error) {
    console.error("Помилка збереження кошика:", error);
  }
}

// ---------- Web Storage: улюблене ----------

function loadFavoritesFromStorage() {
  try {
    return JSON.parse(localStorage.getItem(FAVORITES_STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveFavoritesToStorage() {
  localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteProductIds));
}

// ---------- Запит до сервера ----------

async function fetchProducts() {
  const response = await fetch("https://fakestoreapi.com/products?limit=20");

  if (!response.ok) {
    throw new Error(`HTTP помилка: ${response.status}`);
  }

  return await response.json();
}

// ===================== ЛР №17: читання та валідація URL =====================

// Читає стан каталогу з адресного рядка і валідує кожен параметр
function readStateFromURL() {
  const params = new URLSearchParams(window.location.search);

  const q = (params.get("q") || "").trim().slice(0, MAX_QUERY_LENGTH);
  const category = params.get("category") || CATALOG_DEFAULTS.category;

  const rawSort = params.get("sort");
  const sort = ALLOWED_SORTS.includes(rawSort) ? rawSort : CATALOG_DEFAULTS.sort;

  const rawPage = Number.parseInt(params.get("page"), 10);
  const page =
    Number.isInteger(rawPage) && rawPage > 0 ? rawPage : CATALOG_DEFAULTS.page;

  return { q, category, sort, page };
}

function getAvailableCategories(products) {
  return [...new Set(products.map((product) => product.category))];
}

// Перевіряє, чи існує категорія з URL у реальному каталозі
function validateCategory(category) {
  const categories = getAvailableCategories(globalStoreProducts);
  return categories.includes(category) ? category : CATALOG_DEFAULTS.category;
}

// ===================== ЛР №17: запис стану в URL =====================

function buildCatalogURL(state) {
  const url = new URL(window.location.href);
  const params = new URLSearchParams();

  if (state.q) params.set("q", state.q);
  if (state.category !== CATALOG_DEFAULTS.category) params.set("category", state.category);
  if (state.sort !== CATALOG_DEFAULTS.sort) params.set("sort", state.sort);
  if (state.page !== CATALOG_DEFAULTS.page) params.set("page", String(state.page));

  url.search = params.toString();
  return url;
}

// mode: 'push' — новий запис в історії, 'replace' — заміна поточного запису
function syncURL(mode = "push") {
  const newURL = buildCatalogURL(catalogState);

  if (newURL.href === window.location.href) return;

  const stateSnapshot = { ...catalogState };

  if (mode === "replace") {
    history.replaceState(stateSnapshot, "", newURL);
  } else {
    history.pushState(stateSnapshot, "", newURL);
  }
}

// ===================== ЛР №17: конвеєр обробки товарів =====================

// Етап 1. Фільтрація за запитом та категорією
function filterProducts(products, { q, category }) {
  const normalizedQuery = q.toLowerCase();

  return products.filter((product) => {
    const matchesQuery = product.title.toLowerCase().includes(normalizedQuery);
    const matchesCategory = category === "all" || product.category === category;
    return matchesQuery && matchesCategory;
  });
}

// Етап 2. Сортування (працюємо з копією, бо sort() мутує масив)
function sortProducts(products, sort) {
  const sorted = [...products];

  switch (sort) {
    case "price_asc":
      return sorted.sort((a, b) => a.price - b.price);
    case "price_desc":
      return sorted.sort((a, b) => b.price - a.price);
    case "title_asc":
      return sorted.sort((a, b) => a.title.localeCompare(b.title));
    case "rating_desc":
      return sorted.sort((a, b) => (b.rating?.rate ?? 0) - (a.rating?.rate ?? 0));
    default:
      return sorted;
  }
}

// Етап 3. Пагінація через slice()
function paginateProducts(products, page, perPage) {
  const totalItems = products.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
  const currentPage = Math.min(Math.max(page, 1), totalPages);

  const startIndex = (currentPage - 1) * perPage;
  const endIndex = startIndex + perPage;

  return {
    items: products.slice(startIndex, endIndex),
    totalItems,
    totalPages,
    currentPage,
    startIndex,
  };
}

// ===================== Каталог: рендеринг =====================

function renderProducts(products) {
  if (products.length === 0) {
    container.innerHTML = "<p>Товарів не знайдено.</p>";
    return;
  }

  container.innerHTML = products
    .map(
      (product) => `
        <article class="product-card" draggable="true" data-id="${product.id}">
          <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.title)}" draggable="false">
          <h3>${escapeHtml(product.title)}</h3>
          <p class="rating">★ ${escapeHtml(product.rating?.rate ?? "—")}</p>
          <p class="price">$${escapeHtml(product.price)}</p>
          <button class="btn btn-buy" data-id="${product.id}">Купити</button>
        </article>
      `,
    )
    .join("");
}

function renderCatalogInfo(totalItems, startIndex, shownCount) {
  if (!catalogInfo) return;

  if (totalItems === 0) {
    // textContent, а не innerHTML: запит із URL не виконується як HTML
    catalogInfo.textContent = catalogState.q
      ? `За запитом «${catalogState.q}» нічого не знайдено`
      : "У цій категорії поки немає товарів";
    return;
  }

  const from = startIndex + 1;
  const to = startIndex + shownCount;
  catalogInfo.textContent = `Показано ${from}–${to} з ${totalItems} товарів`;
}

function renderPagination(currentPage, totalPages) {
  if (!paginationContainer) return;

  if (totalPages <= 1) {
    paginationContainer.innerHTML = "";
    return;
  }

  const pageNumbers = Array.from({ length: totalPages }, (_, index) => index + 1);

  paginationContainer.innerHTML = `
    <button class="page-btn" data-page="${currentPage - 1}"
      ${currentPage === 1 ? "disabled" : ""}>Попередня</button>

    ${pageNumbers
      .map(
        (number) => `
      <button class="page-btn ${number === currentPage ? "is-active" : ""}"
        data-page="${number}"
        ${number === currentPage ? 'aria-current="page"' : ""}>${number}</button>
    `,
      )
      .join("")}

    <button class="page-btn" data-page="${currentPage + 1}"
      ${currentPage === totalPages ? "disabled" : ""}>Наступна</button>
  `;
}

// Головна функція: стан → конвеєр → DOM → URL
function updateCatalog(historyMode = null) {
  const filtered = filterProducts(globalStoreProducts, catalogState);
  const sorted = sortProducts(filtered, catalogState.sort);
  const { items, totalItems, totalPages, currentPage, startIndex } =
    paginateProducts(sorted, catalogState.page, PRODUCTS_PER_PAGE);

  // Неіснуюча сторінка з URL (наприклад, ?page=99) виправляється
  if (currentPage !== catalogState.page) {
    catalogState.page = currentPage;
    historyMode = historyMode || "replace";
  }

  renderProducts(items);
  renderPagination(currentPage, totalPages);
  renderCatalogInfo(totalItems, startIndex, items.length);

  if (historyMode) {
    syncURL(historyMode);
  }
}

// Заповнює список категорій на основі реальних даних
function populateCategorySelect(products) {
  if (!categorySelect) return;

  const categories = getAvailableCategories(products);

  categorySelect.innerHTML = '<option value="all">Усі категорії</option>';

  categories.forEach((category) => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category.charAt(0).toUpperCase() + category.slice(1);
    categorySelect.append(option);
  });
}

// Переносить значення стану в елементи керування
function applyStateToControls() {
  if (searchInput) searchInput.value = catalogState.q;
  if (categorySelect) categorySelect.value = catalogState.category;
  if (sortSelect) sortSelect.value = catalogState.sort;
}

// ===================== ЛР №17: обробка подій каталогу =====================

// Універсальний debounce на основі setTimeout/clearTimeout (ЛР №11)
function debounce(callback, delay = 300) {
  let timerId = null;
  return (...args) => {
    clearTimeout(timerId);
    timerId = setTimeout(() => callback(...args), delay);
  };
}

// Живий пошук: replaceState, щоб не засмічувати історію
if (searchInput) {
  const handleSearch = debounce((value) => {
    catalogState.q = value.trim().slice(0, MAX_QUERY_LENGTH);
    catalogState.page = 1;
    updateCatalog("replace");
  }, 300);

  searchInput.addEventListener("input", (event) => handleSearch(event.target.value));
}

// Категорія: pushState
categorySelect?.addEventListener("change", (event) => {
  catalogState.category = event.target.value;
  catalogState.page = 1;
  updateCatalog("push");
});

// Сортування: pushState
sortSelect?.addEventListener("change", (event) => {
  catalogState.sort = event.target.value;
  catalogState.page = 1;
  updateCatalog("push");
});

// Скидання фільтрів до значень за замовчуванням
resetFiltersBtn?.addEventListener("click", () => {
  catalogState = { ...CATALOG_DEFAULTS };
  applyStateToControls();
  updateCatalog("push");
});

// Пагінація через делегування на контейнер
paginationContainer?.addEventListener("click", (event) => {
  const button = event.target.closest(".page-btn");
  if (!button || button.disabled) return;

  const targetPage = Number(button.dataset.page);
  if (targetPage === catalogState.page) return;

  catalogState.page = targetPage;
  updateCatalog("push");

  document.querySelector(".catalog-toolbar")?.scrollIntoView({ behavior: "smooth" });
});

// Кнопки «Назад / Вперед» браузера: лише читаємо URL, без pushState
window.addEventListener("popstate", () => {
  catalogState = readStateFromURL();
  catalogState.category = validateCategory(catalogState.category);

  applyStateToControls();
  updateCatalog();
});

// Поділитися посиланням через Clipboard API
shareLinkBtn?.addEventListener("click", async () => {
  const originalText = shareLinkBtn.textContent;

  try {
    await navigator.clipboard.writeText(window.location.href);
    shareLinkBtn.textContent = "✅ Скопійовано";
  } catch (error) {
    console.error("Не вдалося скопіювати посилання:", error);
    window.prompt("Скопіюйте посилання вручну:", window.location.href);
  }

  setTimeout(() => {
    shareLinkBtn.textContent = originalText;
  }, 2000);
});

// ---------- Кошик ----------

function addToCart(product) {
  const existingItem = cart.find((item) => item.id === product.id);

  if (existingItem) {
    existingItem.quantity += 1;
  } else {
    cart.push({
      id: product.id,
      title: product.title,
      price: product.price,
      image: product.image,
      quantity: 1,
    });
  }

  updateUI();
  renderCartItems();
}

container.addEventListener("click", (event) => {
  if (!event.target.classList.contains("btn-buy")) return;

  const productId = Number(event.target.dataset.id);
  const selectedProduct = globalStoreProducts.find((p) => p.id === productId);

  if (selectedProduct) {
    addToCart(selectedProduct);
  }
});

function calculateTotal() {
  return cart.reduce((total, item) => total + item.price * item.quantity, 0);
}

function calculateTotalWithPromo() {
  const promo = (orderPromoInput?.value || "").trim().toUpperCase();
  const discount = (PROMO_CODES[promo] ?? 0) / 100;
  return calculateTotal() * (1 - discount);
}

function renderCartCounter() {
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  if (cartCounter) {
    cartCounter.textContent = totalItems;
  }
}

// Оновлює бейдж і зберігає кошик після будь-якої зміни
function updateUI() {
  renderCartCounter();
  saveCartToStorage();
}

function renderCartItems() {
  if (cart.length === 0) {
    cartItemsContainer.innerHTML = "<p>Кошик порожній.</p>";
  } else {
    cartItemsContainer.innerHTML = cart
      .map(
        (item) => `
          <div class="cart-item">
            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}">
            <div>
              <h4>${escapeHtml(item.title)}</h4>
              <p>$${escapeHtml(item.price)}</p>
            </div>
            <div class="quantity-controls">
              <button class="btn-minus" data-id="${item.id}">−</button>
              <span>${item.quantity}</span>
              <button class="btn-plus" data-id="${item.id}">+</button>
            </div>
          </div>
        `,
      )
      .join("");
  }

  totalSumEl.textContent = calculateTotalWithPromo().toFixed(2);
}

cartItemsContainer.addEventListener("click", (event) => {
  const id = Number(event.target.dataset.id);
  const item = cart.find((p) => p.id === id);

  if (!item) return;

  if (event.target.classList.contains("btn-plus")) {
    item.quantity += 1;
  }

  if (event.target.classList.contains("btn-minus")) {
    item.quantity -= 1;
    if (item.quantity <= 0) {
      cart = cart.filter((p) => p.id !== id);
    }
  }

  updateUI();
  renderCartItems();
});

// ---------- Модалка кошика ----------

function openCartModal() {
  cartOverlay.classList.remove("hidden");
  renderCartItems();
}

function closeCartModal() {
  cartOverlay.classList.add("hidden");
}

cartButton.addEventListener("click", openCartModal);
closeBtn.addEventListener("click", closeCartModal);

cartOverlay.addEventListener("click", (event) => {
  if (event.target === cartOverlay) {
    closeCartModal();
  }
});

orderPromoInput?.addEventListener("input", renderCartItems);

// ---------- Улюблене (Drag-and-Drop + збереження) ----------

container.addEventListener("dragstart", (event) => {
  if (event.target.classList.contains("product-card")) {
    event.dataTransfer.setData("text/plain", event.target.dataset.id);
    event.target.classList.add("dragging");
  }
});

container.addEventListener("dragend", (event) => {
  if (event.target.classList.contains("product-card")) {
    event.target.classList.remove("dragging");
  }
});

favoritesZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  favoritesZone.classList.add("drag-over");
});

favoritesZone.addEventListener("dragleave", () => {
  favoritesZone.classList.remove("drag-over");
});

favoritesZone.addEventListener("drop", (event) => {
  event.preventDefault();
  favoritesZone.classList.remove("drag-over");

  const productId = Number(event.dataTransfer.getData("text/plain"));
  if (!productId || favoriteProductIds.includes(productId)) return;

  favoriteProductIds.push(productId);
  saveFavoritesToStorage();
  renderFavoritesZone();
});

favoritesZone.addEventListener("click", (event) => {
  if (!event.target.classList.contains("btn-remove-fav")) return;

  const id = Number(event.target.dataset.id);
  favoriteProductIds = favoriteProductIds.filter((x) => x !== id);
  saveFavoritesToStorage();
  renderFavoritesZone();
});

function renderFavoritesZone() {
  if (favoriteProductIds.length === 0) {
    favoritesZone.innerHTML = '<p class="empty-fav">Перетягніть сюди товари в Улюблене</p>';
    return;
  }

  const favoriteItems = globalStoreProducts.filter((p) =>
    favoriteProductIds.includes(p.id),
  );

  favoritesZone.innerHTML = `
    <h4>Обрані товари (${favoriteItems.length}):</h4>
    <div class="fav-chips">
      ${favoriteItems
      .map(
        (item) => `
        <span class="fav-chip">
          ${escapeHtml(item.title)}
          <button class="btn-remove-fav" data-id="${item.id}">×</button>
        </span>`,
      )
      .join("")}
    </div>
  `;
}

// ---------- Перемикач теми ----------

function applyTheme(themeName) {
  const isDark = themeName === "dark";
  document.documentElement.classList.toggle("dark-theme", isDark);

  const icon = themeToggleBtn?.querySelector(".theme-icon");
  const text = themeToggleBtn?.querySelector(".theme-text");
  if (icon) icon.textContent = isDark ? "☀️" : "🌙";
  if (text) text.textContent = isDark ? "Світла тема" : "Темна тема";
}

function initTheme() {
  const isDark = document.documentElement.classList.contains("dark-theme");
  applyTheme(isDark ? "dark" : "light");
}

themeToggleBtn?.addEventListener("click", () => {
  const isDark = document.documentElement.classList.contains("dark-theme");
  const nextTheme = isDark ? "light" : "dark";

  applyTheme(nextTheme);
  localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
});

// ---------- Чернетка форми (sessionStorage) ----------

function saveOrderFormDraft() {
  const draft = {
    clientName: document.getElementById("clientName").value,
    clientPhone: document.getElementById("clientPhone").value,
    clientEmail: document.getElementById("clientEmail").value,
    orderPromo: orderPromoInput.value,
  };

  sessionStorage.setItem(DRAFT_ORDER_KEY, JSON.stringify(draft));
}

function restoreOrderFormDraft() {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_ORDER_KEY));
    if (!draft) return;

    document.getElementById("clientName").value = draft.clientName || "";
    document.getElementById("clientPhone").value = draft.clientPhone || "";
    document.getElementById("clientEmail").value = draft.clientEmail || "";
    orderPromoInput.value = draft.orderPromo || "";
  } catch (error) {
    console.error("Помилка відновлення чернетки:", error);
  }
}

orderForm?.addEventListener("input", saveOrderFormDraft);

// ---------- Оформлення замовлення у модальному вікні ----------

function cleanPhone(value) {
  return value.replace(/[\s()\-]/g, "");
}

function cleanText(value) {
  return value.trim().replace(/\s+/g, " ");
}

function validateCheckoutForm(name, phone, email) {
  let isValid = true;

  document.getElementById("nameError").textContent = "";
  document.getElementById("phoneError").textContent = "";
  document.getElementById("emailError").textContent = "";

  const words = name.split(" ").filter(Boolean);
  if (words.length < 2 || name.length < 5) {
    document.getElementById("nameError").textContent =
      "Введіть повне ім'я та прізвище (щонайменше 2 слова).";
    isValid = false;
  }

  if (!REGEX_ORDER.phone.test(phone)) {
    document.getElementById("phoneError").textContent =
      "Введіть коректний номер у форматі +380XXXXXXXXX.";
    isValid = false;
  }

  if (!REGEX_ORDER.email.test(email)) {
    document.getElementById("emailError").textContent =
      "Введіть дійсну поштову адресу (наприклад, user@mail.com).";
    isValid = false;
  }

  return isValid;
}

function completeCheckoutProcess(name, phone, email, promo) {
  if (cart.length === 0) {
    alert("Ваш кошик порожній! Спочатку додайте товари до кошика.");
    return;
  }

  const subtotal = calculateTotal();
  const discountPercent = PROMO_CODES[promo] ?? 0;
  const discountAmount = Math.round(subtotal * (discountPercent / 100));
  const finalAmount = Math.max(0, subtotal - discountAmount);

  const orderData = {
    customer: { name, phone, email },
    items: cart.map((item) => ({
      id: item.id,
      title: item.title,
      quantity: item.quantity,
      price: item.price,
      cost: Number((item.price * item.quantity).toFixed(2)),
    })),
    promoCode: promo || null,
    discountAmount,
    totalToPay: Number(finalAmount.toFixed(2)),
    createdAt: new Date().toISOString(),
  };

  console.log("Замовлення сформовано (JSON Payload):", JSON.stringify(orderData, null, 2));
  alert(`Дякуємо, ${name}! Замовлення на суму ${finalAmount.toFixed(2)} $ успішно прийнято.`);

  cart = [];
  updateUI();
  renderCartItems();
  orderForm.reset();
  sessionStorage.removeItem(DRAFT_ORDER_KEY);
  closeCartModal();
}

orderForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  const data = new FormData(orderForm);
  const name = cleanText(data.get("clientName") || "");
  const phone = cleanPhone(data.get("clientPhone") || "");
  const email = (data.get("clientEmail") || "").trim().toLowerCase();
  const promo = (data.get("orderPromo") || "").trim().toUpperCase();

  if (!validateCheckoutForm(name, phone, email)) return;

  completeCheckoutProcess(name, phone, email, promo);
});

// ---------- Синхронізація між вкладками ----------

window.addEventListener("storage", (event) => {
  if (event.key === CART_STORAGE_KEY) {
    cart = loadCartFromStorage();
    renderCartCounter();
    renderCartItems();
  }

  if (event.key === THEME_STORAGE_KEY) {
    applyTheme(event.newValue || "light");
  }

  if (event.key === FAVORITES_STORAGE_KEY) {
    favoriteProductIds = loadFavoritesFromStorage();
    renderFavoritesZone();
  }
});

// ===================== Ініціалізація каталогу =====================

async function initShop() {
  loader.classList.remove("hidden");
  container.innerHTML = "";

  try {
    globalStoreProducts = await fetchProducts();
    loader.classList.add("hidden");

    // 1. Список категорій з реальних даних
    populateCategorySelect(globalStoreProducts);

    // 2. Стан з URL із валідацією
    catalogState = readStateFromURL();
    catalogState.category = validateCategory(catalogState.category);

    // 3. Перенесення стану в поля
    applyStateToControls();

    // 4. Рендер; 'replace' виправляє некоректні параметри в адресі
    updateCatalog("replace");
  } catch (error) {
    loader.classList.add("hidden");
    const errorEl = document.createElement("p");
    errorEl.className = "error";
    errorEl.textContent = `Помилка: ${error.message}`;
    container.replaceChildren(errorEl);
  }

  renderFavoritesZone();
}

// ---------- Ініціалізація ----------

renderCartCounter();
initTheme();
restoreOrderFormDraft();
initShop();