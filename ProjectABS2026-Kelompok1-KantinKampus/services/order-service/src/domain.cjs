const STATUS_TRANSITIONS = {
  created: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready"],
  ready: [],
  cancelled: [],
};

function validateOrderInput(body) {
  if (!body || !Array.isArray(body.items) || body.items.length === 0 || body.items.length > 10) {
    return "Pesanan harus berisi 1 sampai 10 item.";
  }
  for (const item of body.items) {
    if (
      !item ||
      typeof item.menuId !== "string" ||
      item.menuId.length === 0 ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 20
    ) {
      return "Setiap item harus memiliki menuId dan quantity bilangan bulat antara 1 dan 20.";
    }
  }
  return null;
}

function canTransition(currentStatus, nextStatus) {
  return Boolean(STATUS_TRANSITIONS[currentStatus]?.includes(nextStatus));
}

module.exports = { canTransition, validateOrderInput };
