export function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

export function normalize(text) {
    return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0142/g, 'l');
}

export function plural(count, one, few, many) {
    if (count === 1) return one;
    const units = count % 10;
    const tens = count % 100;
    return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
}
