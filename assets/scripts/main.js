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

// ---------- Елементи сторінки ----------

const loader = document.getElementById("loader");
const container = document.getElementById("products-container");
const cartButton = document.querySelector(".btn-cart");
const cartCounter = document.querySelector(".cart-counter");
const cartOverlay = document.getElementById("cartOverlay");
const closeBtn = document.getElementById("closeCartBtn");
const cartItemsContainer = document.getElementById("cartItemsContainer");
const totalSumEl = document.getElementById("cartTotalSum");
const searchInput = document.getElementById("searchInput");
const searchResultCount = document.getElementById("searchResultCount");
const favoritesZone = document.getElementById("favoritesZone");
const orderForm = document.getElementById("checkoutOrderForm");
const orderPromoInput = document.getElementById("orderPromo");
const themeToggleBtn = document.getElementById("themeToggleBtn");

// ---------- Стан ----------

let globalStoreProducts = [];
let cart = loadCartFromStorage();
let favoriteProductIds = loadFavoritesFromStorage();

// ---------- Безпека ----------

// Екранує символи, щоб дані з API не могли виконати HTML/JS (XSS)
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
  try {
    const response = await fetch("https://fakestoreapi.com/products?limit=8");

    if (!response.ok) {
      throw new Error(`HTTP помилка: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Помилка завантаження товарів:", error.message);
    throw error;
  }
}

// ---------- Каталог ----------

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
          <p class="price">$${escapeHtml(product.price)}</p>
          <button class="btn btn-buy" data-id="${product.id}">Купити</button>
        </article>
      `,
    )
    .join("");
}

async function initShop() {
  loader.classList.remove("hidden");
  container.innerHTML = "";

  try {
    globalStoreProducts = await fetchProducts();
    loader.classList.add("hidden");
    renderProducts(globalStoreProducts);
  } catch (error) {
    loader.classList.add("hidden");
    const errorEl = document.createElement("p");
    errorEl.className = "error";
    errorEl.textContent = `Помилка: ${error.message}`;
    container.replaceChildren(errorEl);
  }

  // Після завантаження товарів малюємо улюблене, бо воно бере дані з каталогу
  renderFavoritesZone();
}

// ---------- Живий пошук ----------

searchInput?.addEventListener("input", () => {
  const query = searchInput.value.trim().toLowerCase();

  const filtered = globalStoreProducts.filter((product) =>
    product.title.toLowerCase().includes(query),
  );

  renderProducts(filtered);

  if (searchResultCount) {
    searchResultCount.textContent = query
      ? `Знайдено товарів: ${filtered.length}`
      : "";
  }
});

container.addEventListener("click", (event) => {
  if (event.target.classList.contains("btn-buy")) {
    const productId = Number(event.target.dataset.id);
    const selectedProduct = globalStoreProducts.find((p) => p.id === productId);

    if (selectedProduct) {
      addToCart(selectedProduct);
    }
  }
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

function calculateTotal() {
  return cart.reduce((total, item) => total + item.price * item.quantity, 0);
}

// Сума з урахуванням промокоду, яка показується в модалці
function calculateTotalWithPromo() {
  const promo = (orderPromoInput?.value || "").trim().toUpperCase();
  const discount = (PROMO_CODES[promo] ?? 0) / 100;
  return calculateTotal() * (1 - discount);
}

// Оновлює бейдж у шапці без запису в localStorage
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

// Прибирає зайві пробіли та дефіси, дужки з телефону
function cleanPhone(value) {
  return value.replace(/[\s()\-]/g, "");
}

// Прибирає пробіли з країв і дублюючі пробіли всередині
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

// ---------- Ініціалізація ----------

renderCartCounter();
initTheme();
restoreOrderFormDraft();
initShop();