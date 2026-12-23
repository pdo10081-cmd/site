// ---------- Стан ----------

let globalStoreProducts = [];
let favorites = [];

const PROMO_CODES = { SALE10: 10 };

// Корзина читається з localStorage, щоб зберігатися між сторінками
function loadCart() {
  try {
    return JSON.parse(localStorage.getItem("cart")) || [];
  } catch {
    return [];
  }
}

let cart = loadCart();

// ---------- Елементи сторінки ----------

const loader = document.getElementById("loader");
const container = document.getElementById("products-container");
const cartButton = document.querySelector(".btn-cart");
const cartOverlay = document.getElementById("cartOverlay");
const closeBtn = document.getElementById("closeCartBtn");
const cartItemsContainer = document.getElementById("cartItemsContainer");
const searchInput = document.getElementById("searchInput");
const searchResultCount = document.getElementById("searchResultCount");
const favoritesZone = document.getElementById("favoritesZone");
const totalSumEl = document.getElementById("cartTotalSum");
const orderPromoInput = document.getElementById("orderPromo");
const orderForm = document.getElementById("checkoutOrderForm");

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
          <img src="${product.image}" alt="${product.title}" draggable="false">
          <h3>${product.title}</h3>
          <p class="price">$${product.price}</p>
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
}

// ---------- Живий пошук ----------

if (searchInput) {
  searchInput.addEventListener("input", () => {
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
}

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
    cart.push({ ...product, quantity: 1 });
  }

  updateUI();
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

function updateUI() {
  const cartCounter = document.querySelector(".cart-counter");
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  if (cartCounter) {
    cartCounter.textContent = totalItems;
  }

  localStorage.setItem("cart", JSON.stringify(cart));
}

function renderCartItems() {
  if (cart.length === 0) {
    cartItemsContainer.innerHTML = "<p>Кошик порожній.</p>";
  } else {
    cartItemsContainer.innerHTML = cart
      .map(
        (item) => `
          <div class="cart-item">
            <img src="${item.image}" alt="${item.title}">
            <div>
              <h4>${item.title}</h4>
              <p>$${item.price}</p>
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
    if (item.quantity === 0) {
      cart = cart.filter((p) => p.id !== id);
    }
  }

  renderCartItems();
  updateUI();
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

// ---------- Улюблене (Drag-and-Drop) ----------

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
  const product = globalStoreProducts.find((p) => p.id === productId);

  if (!product) return;
  if (favorites.some((p) => p.id === productId)) return;

  favorites.push(product);
  renderFavorites();
});

function renderFavorites() {
  favoritesZone.replaceChildren();

  const hint = document.createElement("p");
  hint.textContent = "Перетягніть сюди товари в Улюблене";
  favoritesZone.append(hint);

  favorites.forEach((product) => {
    const item = document.createElement("div");
    item.className = "fav-item";
    item.textContent = product.title;
    favoritesZone.append(item);
  });
}

// ---------- Оформлення замовлення у модальному вікні ----------

const REGEX_ORDER = {
  phone: /^\+?380\d{9}$/,
  email: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
};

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
  closeCartModal();
}

if (orderForm) {
  orderForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const data = new FormData(orderForm);
    const name = cleanText(data.get("clientName") || "");
    const phone = cleanPhone(data.get("clientPhone") || "");
    const email = (data.get("clientEmail") || "").trim().toLowerCase();
    const promo = (data.get("orderPromo") || "").trim().toUpperCase();

    if (!validateCheckoutForm(name, phone, email)) return;

    completeCheckoutProcess(name, phone, email, promo);
  });
}

// ---------- Ініціалізація ----------

updateUI();
initShop();