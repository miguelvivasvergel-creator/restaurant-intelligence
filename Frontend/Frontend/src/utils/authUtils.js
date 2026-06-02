export const decodeToken = (token) => {
  if (!token) return null;
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(window.atob(base64).split('').map(function(c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));

    return JSON.parse(jsonPayload);
  } catch (e) {
    console.error("Error decoding token:", e);
    return null;
  }
};

export const getUserRole = () => {
  const token = sessionStorage.getItem("staff_token") || localStorage.getItem("token");
  if (!token) return null;
  const decoded = decodeToken(token);
  return decoded?.role || null;
};

export const getUserRestaurantId = () => {
  const token = sessionStorage.getItem("staff_token") || localStorage.getItem("token");
  if (!token) return null;
  const decoded = decodeToken(token);
  return decoded?.restaurant_id || null;
};
