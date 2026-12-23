// ===================== ЛР №18: утиліти =====================

// "clientUnitCost" -> "client_unit_cost"
function toSnakeCase(str) {
  return str.replace(/([A-Z])/g, "_$1").toLowerCase();
}

// Рекурсивно перетворює ключі об'єкта або масиву у snake_case
function convertKeysToSnakeCase(data) {
  if (Array.isArray(data)) {
    return data.map((item) => convertKeysToSnakeCase(item));
  }

  if (data !== null && typeof data === "object" && !(data instanceof Date)) {
    return Object.fromEntries(
      Object.entries(data).map(([key, value]) => [
        toSnakeCase(key),
        convertKeysToSnakeCase(value),
      ]),
    );
  }

  return data;
}

// Рекурсивно заморожує об'єкт і всі вкладені об'єкти та масиви
function deepFreeze(targetObject) {
  if (targetObject === null || typeof targetObject !== "object") {
    return targetObject;
  }

  for (const name of Object.getOwnPropertyNames(targetObject)) {
    const value = targetObject[name];
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      deepFreeze(value);
    }
  }

  return Object.freeze(targetObject);
}

// ===================== ЛР №18: сервісний шар замовлення =====================

class OrderProcessingService {
  constructor({
    apiEndpoint = "https://api.techshop.ua/v1/orders",
    allowedPaymentMethods = ["card_online", "cash_on_delivery", "apple_pay"],
    currency = "UAH",
  } = {}) {
    this.apiEndpoint = apiEndpoint;
    this.currency = currency;
    this.allowedPaymentMethods = Object.freeze([...allowedPaymentMethods]);
  }

  buildOrderDTO(rawFormData, rawCartItems) {
    // 1. Глибока ізоляція кошика: не змінюємо стан у пам'яті та localStorage
    const safeCart = structuredClone(rawCartItems);

    if (!Array.isArray(safeCart) || safeCart.length === 0) {
      throw new Error("Неможливо оформити порожнє замовлення!");
    }

    // 2. Деструктуризація з аліасами та значеннями за замовчуванням
    const {
      client_name: rawName = "",
      client_phone: rawPhone = "",
      client_email: rawEmail = "",
      delivery_city: rawCity = "",
      delivery_branch: rawBranch = "",
      payment_type: rawPayment = "card_online",
      order_comment: rawComment = "",
      promo_code: rawPromo = "",
    } = rawFormData || {};

    // 3. Санітизація даних покупця
    const cleanCustomer = {
      fullName: rawName.trim(),
      phone: rawPhone.replace(/[^\d+]/g, "").trim(),
      email: rawEmail.trim().toLowerCase(),
    };

    if (!cleanCustomer.fullName || cleanCustomer.phone.length < 10) {
      throw new Error("Перевірте коректність імені та номера телефону!");
    }

    // 4. Білий список методів оплати
    const paymentMethod = this.allowedPaymentMethods.includes(rawPayment)
      ? rawPayment
      : "card_online";

    // 5. Нормалізація товарів
    const cleanItems = safeCart.map(({ id, quantity = 1, price }) => {
      const parsedQty = Number.parseInt(quantity, 10);
      const parsedPrice = Number.parseFloat(price);

      if (Number.isNaN(parsedQty) || parsedQty <= 0) {
        throw new Error(`Некоректна кількість товару з ID ${id}`);
      }
      if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
        throw new Error(`Некоректна ціна товару з ID ${id}`);
      }

      return {
        productId: id,
        quantity: parsedQty,
        clientUnitCost: Number(parsedPrice.toFixed(2)),
      };
    });

    // 6. Проміжний об'єкт у camelCase
    const parsedBranch = Number.parseInt(rawBranch, 10);
    const clientOrderObject = {
      customer: cleanCustomer,
      delivery: {
        city: rawCity.trim(),
        branchId: Number.isInteger(parsedBranch) && parsedBranch > 0 ? parsedBranch : null,
      },
      paymentMethod,
      comment: rawComment.trim() || null,
      promoCode: rawPromo.trim() ? rawPromo.trim().toUpperCase() : null,
      items: cleanItems,
      currency: this.currency,
      clientTimestamp: new Date().toISOString(),
    };

    // 7. Видаляємо null-поля верхнього рівня
    const sanitizedOrder = Object.fromEntries(
      Object.entries(clientOrderObject).filter(([, value]) => value !== null),
    );

    // 8. snake_case для бекенда
    const serverPayloadDTO = convertKeysToSnakeCase(sanitizedOrder);

    // 9. Глибоке заморожування
    return deepFreeze(serverPayloadDTO);
  }

  prepareRequestPayload(orderDTO) {
    return {
      url: this.apiEndpoint,
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        Accept: "application/json",
      },
      body: JSON.stringify(orderDTO),
    };
  }

  parseServerResponse(rawJsonResponse) {
    const orderId = rawJsonResponse?.data?.order_id ?? "UNKNOWN";
    const status = rawJsonResponse?.status ?? 500;
    const isSuccess = rawJsonResponse?.success === true;

    if (!rawJsonResponse || !isSuccess || Object.hasOwn(rawJsonResponse, "error")) {
      return {
        success: false,
        status,
        error: rawJsonResponse?.error?.message ?? "Помилка обробки замовлення сервером",
      };
    }

    return {
      success: true,
      orderId,
      status,
      confirmationMessage: `Дякуємо! Ваше замовлення #${orderId} успішно сформовано.`,
    };
  }
}