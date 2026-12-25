export function read() {
  try {
    return JSON.parse(localStorage.getItem("hogwarts1")) || {};
  } catch {
    return {};
  }
}
export function save(data) {
  try {
    localStorage.setItem("hogwarts1", JSON.stringify(data));
  } catch {
    alert("Хранилище недоступно. Изменения останутся только до перезагрузки.");
  }
}
