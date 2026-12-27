function checkout(subtotal, percent) {
  const discount = subtotal * percent / 100
  return subtotal - discount
}
