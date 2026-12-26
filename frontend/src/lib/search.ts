export const foldVietnamese = (text: string) => text.trim().toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replaceAll('đ', 'd').replace(/\s+/g, ' ')
