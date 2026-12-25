// config.js
// Замените URL на актуальный URL вашего развёртывания Google Apps Script (Web App).
// Публичный API-адрес используется для JSONP-запросов с GitHub Pages.
const SLAY_CONFIG = {
  API_URL: "https://script.google.com/macros/s/AKfycbxqbTkcq1DKby40lce9GRgBc_PM75hfPRWhlx8q4e5N9Ahcmygajc7S1GGU0CHRvgrsPw/exec",
  // Технические идентификаторы номинаций для голосования
  NOMINATION_IDS: [
    "king", "queen", "meme", "nerd",
    "streamer_of_year", "cs_player_of_year", "dota_player_of_year",
    "crush_of_year", "beauty_of_year",
    "couple", "friends"
  ],
  EVENT_NOMINATION_ID: "event",
  MAX_PHOTO_SIZE_MB: 5,
  ALLOWED_PHOTO_TYPES: ["image/jpeg", "image/png", "image/webp"]
};