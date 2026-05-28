import api from "../api/api";

export const authService = {
  /** Autentica al usuario y retorna el token */
  login: (email, password) => {
    const formData = new FormData();
    formData.append("username", email);
    formData.append("password", password);
    return api
      .post("/auth/login", formData, { headers: { "Content-Type": "multipart/form-data" } })
      .then((r) => r.data);
  },

  /** Registra un nuevo usuario manager */
  register: (username, email, password, restaurant_name, phone, address) => {
    return api
      .post("/auth/register", { username, email, password, restaurant_name, phone, address })
      .then((r) => r.data);
  },

  /** Autentica un empleado mediante PIN */
  staffLogin: (restaurantId, pin) => {
    return api
      .post("/auth/staff-login", { restaurant_id: restaurantId, pin })
      .then((r) => r.data);
  },
};
