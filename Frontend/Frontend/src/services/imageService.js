import axios from "axios";

const IMGBB_API_KEY = "8ccf05c414c1a22a0bfb1f8715875edd";

export const imageService = {
  /**
   * Sube una imagen a ImgBB y devuelve la URL directa.
   * @param {File} file - El archivo de imagen desde un input type="file"
   * @returns {Promise<string>} - La URL de la imagen subida
   */
  uploadImage: async (file) => {
    if (!file) return null;

    const formData = new FormData();
    formData.append("image", file);

    try {
      const response = await axios.post(
        `https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`,
        formData
      );

      if (response.data && response.data.data && response.data.data.url) {
        return response.data.data.url;
      }
      
      throw new Error("No se pudo obtener la URL de la imagen");
    } catch (error) {
      console.error("Error subiendo imagen a ImgBB:", error);
      throw error;
    }
  },
};
