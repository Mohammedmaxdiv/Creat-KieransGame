import type { CharacterPreset, FullOutfitPreset } from '../data/catalogs';
import type { PantsStyleId, ShoesStyleId } from '../types/character';

function svgDataUri(inner: string, bg = '#0f1019'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80"><rect width="80" height="80" rx="12" fill="${bg}"/>${inner}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getHairPreview(styleId: number, hairColor = '#38bdf8'): string {
  const c = hairColor || '#38bdf8';
  const shade = '#0f172a';
  const head = `<circle cx="40" cy="40" r="14" fill="#e2e8f0" opacity="0.22"/>`;
  switch (styleId) {
    case 0:
      return svgDataUri(`${head}<path d="M24 38c0-14 10-23 18-23s16 7 15 20c-3-6-10-9-16-8-7 1-12 5-17 11z" fill="${c}" stroke="${shade}" stroke-width="1.2"/><path d="M27 28c6-10 19-11 27-4" fill="none" stroke="#ffffff" stroke-opacity="0.38" stroke-width="2" stroke-linecap="round"/>`);
    case 1:
      return svgDataUri(`${head}<path d="M23 44c1-16 8-27 17-27s16 11 17 27l-5 10-4-9-4 10-4-10-4 10-4-9-4 9z" fill="${c}" stroke="${shade}" stroke-width="1.2"/>`);
    case 2:
      return svgDataUri(`${head}<path d="M21 48c2-18 8-30 19-30s17 12 19 30l-7 14-5-11-7 13-7-13-5 11z" fill="${c}" stroke="${shade}" stroke-width="1.2"/><path d="M21 48l-5 8m43-8l5 8" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`);
    case 3:
      return svgDataUri(`${head}<path d="M22 36c0-12 8-20 18-20s18 8 18 20v32H50V40H30v28h-8z" fill="${c}" stroke="${shade}" stroke-width="1.2"/>`);
    case 4:
      return svgDataUri(`${head}<path d="M22 34c0-11 8-19 18-19s18 8 18 19c4 10-2 20 2 32H49c-2-10-1-20-9-20s-7 10-9 20H20c4-12-2-22 2-32z" fill="${c}" stroke="${shade}" stroke-width="1.2"/>`);
    case 5:
      return svgDataUri(`${head}<path d="M25 36c1-12 7-18 15-18s14 6 15 18c-3-4-9-6-15-6s-12 2-15 6z" fill="${c}" stroke="${shade}" stroke-width="1.2"/>`);
    case 6:
      return svgDataUri(`${head}<path d="M22 40l-4-12 10 3 2-15 10 8 9-12 3 14 10-4-5 14c-6-5-12-7-17-7s-12 2-18 11z" fill="${c}" stroke="${shade}" stroke-width="1.2"/>`);
    case 7:
      return svgDataUri(`${head}<path d="M20 44l3-15-4-4 10-11 8-4 8 4 10 11-4 4 3 15-7-6-4 7-6-6-6 6-4-7z" fill="${c}" stroke="${shade}" stroke-width="1.2"/>`);
    case 8:
      return svgDataUri(`${head}<path d="M26 37c0-15 7-25 14-25 8 0 14 10 14 25-4-8-9-11-14-11s-10 3-14 11z" fill="${c}" stroke="${shade}" stroke-width="1.2"/>`);
    case 9:
      return svgDataUri(`${head}<path d="M24 40c1-14 8-22 16-22s15 8 16 22c-6-9-14-12-22-4l-4 7z" fill="${c}" stroke="${shade}" stroke-width="1.2"/>`);
    case 10:
      return svgDataUri(`${head}<path d="M24 40c0-14 7-22 16-22s16 8 16 22c-6-7-12-10-16-4-4-6-10-3-16 4z" fill="${c}" stroke="${shade}" stroke-width="1.2"/>`);
    case 11:
    default:
      return svgDataUri(`${head}<path d="M25 36c1-11 7-17 15-17s14 6 15 17z" fill="${c}"/><circle cx="53" cy="24" r="4" fill="#d4af37"/><path d="M55 24c10 4 12 22 6 38-6-9-9-22-6-38z" fill="${c}" stroke="${shade}" stroke-width="1.2"/>`);
  }
}

export function getOutfitTopPreview(outfitId: number, main = '#3b82f6', accent = '#d4af37'): string {
  const m = main || '#3b82f6';
  const a = accent || '#d4af37';
  switch (outfitId) {
    case 0: // Royal Shirt
      return svgDataUri(`<path d="M22 22l12-6h12l12 6 8 16-10 5-4-11v34H28V32l-4 11-10-5z" fill="${m}" stroke="#ffffff" stroke-opacity="0.25" stroke-width="1.2"/><path d="M35 16l5 12 5-12" fill="none" stroke="${a}" stroke-width="2"/>`);
    case 1: // Hanbok
      return svgDataUri(`<path d="M20 22l14-6h12l14 6 8 18-10 4-4-12-2 36H28l-2-36-4 12-10-4z" fill="${m}"/><path d="M32 16l10 14 8-12" fill="none" stroke="${a}" stroke-width="2.5"/><rect x="28" y="42" width="24" height="4" fill="${a}"/>`);
    case 2: // Cyber jacket
      return svgDataUri(`<path d="M22 20l10-6h16l10 6 8 22-9 3-5-14v32H28V31l-5 14-9-3z" fill="#181822" stroke="${a}" stroke-width="1.5"/><rect x="33" y="11" width="14" height="7" rx="2" fill="${a}"/><line x1="40" y1="18" x2="40" y2="62" stroke="${a}" stroke-width="1.8"/>`);
    case 3: // Kimono
      return svgDataUri(`<path d="M20 20l14-5h12l14 5 10 24-12 4-4-14v34H26V34l-4 14-12-4z" fill="${m}"/><path d="M33 15l7 16 7-16" fill="#f8fafc"/><path d="M32 15l8 18 8-18" fill="none" stroke="${a}" stroke-width="2.2"/><rect x="26" y="43" width="28" height="6" fill="${a}"/>`);
    case 4: // Academy blazer
      return svgDataUri(`<path d="M22 21l12-6h12l12 6 8 20-9 3-5-13v33H28V31l-5 13-9-3z" fill="${m}"/><polygon points="34,15 46,15 40,34" fill="#f8fafc"/><polygon points="39,18 41,18 42,35 40,38 38,35" fill="${a}"/>`);
    case 5: // Royal long coat
      return svgDataUri(`<path d="M21 20l12-7h14l12 7 9 22-9 3-5-13 4 38H22l4-38-5 13-9-3z" fill="${m}"/><path d="M31 12l9 14 9-14" fill="none" stroke="${a}" stroke-width="2.2"/><circle cx="40" cy="30" r="3" fill="${a}"/>`);
    case 6: // Street hoodie
      return svgDataUri(`<path d="M22 22l11-6h14l11 6 8 21-9 3-5-14v31H28V32l-5 14-9-3z" fill="${m}"/><ellipse cx="40" cy="17" rx="9" ry="5" fill="${m}" stroke="#ffffff" stroke-opacity="0.3" stroke-width="1.2"/><line x1="36" y1="22" x2="36" y2="36" stroke="${a}" stroke-width="2"/><line x1="44" y1="22" x2="44" y2="36" stroke="${a}" stroke-width="2"/>`);
    case 7: // Noble gold vest
      return svgDataUri(`<path d="M23 21l11-6h12l11 6 8 20-9 3-5-13v32H29V31l-5 13-9-3z" fill="${m}"/><rect x="19" y="18" width="11" height="4" rx="1.5" fill="${a}"/><rect x="50" y="18" width="11" height="4" rx="1.5" fill="${a}"/><rect x="29" y="46" width="22" height="3" fill="${a}"/>`);
    case 8: // Star cape
      return svgDataUri(`<path d="M16 24l16-8h16l16 8 6 44H10z" fill="${m}" opacity="0.88"/><path d="M28 22l12-6 12 6v36H28z" fill="#181822"/><circle cx="40" cy="24" r="3.5" fill="${a}"/>`);
    case 9: // Athletic top
      return svgDataUri(`<path d="M23 21l11-5h12l11 5 7 18-9 3-4-11v33H29V31l-4 11-9-3z" fill="${m}"/><circle cx="48" cy="29" r="3" fill="none" stroke="${a}" stroke-width="2"/>`);
    case 10: // Silver Knight Armor
      return svgDataUri(`<path d="M22 22l11-6h14l11 6 8 18-9 3-4-12v35H27V31l-4 12-9-3z" fill="${m}" stroke="#94a3b8" stroke-width="1.2"/><path d="M44 14c8-2 15 3 16 12-5 3-10 3-14 0z" fill="#373c46"/><path d="M18 19c4-4 10-3 12 3l-9 5z" fill="#cbd5e1"/><polygon points="40,22 42,27 47,27 43,30 44,35 40,32 36,35 37,30 33,27 38,27" fill="${a}"/><line x1="30" y1="20" x2="50" y2="44" stroke="#475569" stroke-width="2.2"/>`);
    case 11: // Trickster Court Suit
    default:
      return svgDataUri(`<path d="M23 23l11-6h12l11 6 8 18-9 3-4-12v34H28V32l-4 12-9-3z" fill="#181822"/><rect x="33" y="13" width="14" height="3.5" rx="1.5" fill="#09090e"/><polygon points="24,22 30,30 36,22" fill="${m}"/><polygon points="36,22 40,31 44,22" fill="${a}"/><polygon points="44,22 50,30 56,22" fill="${m}"/>`);
  }
}

export function getPantsPreview(style: PantsStyleId, color = '#1e293b', accent = '#d4af37'): string {
  const c = color || '#1e293b';
  const a = accent || '#d4af37';
  switch (style) {
    case 'shorts':
      return svgDataUri(`<path d="M25 18h30l4 28H45l-5-14-5 14H21z" fill="${c}" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.2"/>`);
    case 'skirt':
      return svgDataUri(`<path d="M28 20h24l12 36H16z" fill="${c}" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.2"/><path d="M32 20l-4 36M40 20v36M48 20l4 36" stroke="#000000" stroke-opacity="0.28" stroke-width="1.5"/>`);
    case 'cargo':
      return svgDataUri(`<path d="M25 14h30l3 52H44l-4-32-4 32H22z" fill="${c}"/><rect x="19" y="32" width="7" height="11" rx="1.5" fill="${a}"/><rect x="54" y="32" width="7" height="11" rx="1.5" fill="${a}"/>`);
    case 'relaxed':
      return svgDataUri(`<path d="M23 14h34l5 52H43l-3-30-3 30H18z" fill="${c}" stroke="#ffffff" stroke-opacity="0.2" stroke-width="1.2"/>`);
    case 'slim':
    default:
      return svgDataUri(`<path d="M26 14h28l2 52H44l-4-34-4 34H24z" fill="${c}" stroke="#ffffff" stroke-opacity="0.2" stroke-width="1.2"/>`);
  }
}

export function getShoesPreview(style: ShoesStyleId, color = '#111827', accent = '#d4af37'): string {
  const c = color || '#111827';
  const a = accent || '#d4af37';
  switch (style) {
    case 'tall':
      return svgDataUri(`<path d="M26 14h16v32l18 6v10H24V14z" fill="${c}" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.2"/><rect x="26" y="22" width="16" height="4" fill="${a}"/><rect x="23" y="59" width="38" height="4" rx="1.5" fill="#09090e"/>`);
    case 'combat':
      return svgDataUri(`<path d="M25 22h17v24l19 6v10H23V22z" fill="${c}" stroke="${a}" stroke-width="1.2"/><path d="M23 58h39v5H23z" fill="#09090e"/><line x1="34" y1="28" x2="41" y2="28" stroke="${a}" stroke-width="2"/><line x1="34" y1="35" x2="41" y2="35" stroke="${a}" stroke-width="2"/>`);
    case 'sneakers':
      return svgDataUri(`<path d="M22 40h18l20 11v9H20V40z" fill="${c}" stroke="#ffffff" stroke-opacity="0.25" stroke-width="1.2"/><path d="M19 56h43v5H19z" fill="#f8fafc"/><path d="M32 45l14 7" stroke="${a}" stroke-width="2.5" stroke-linecap="round"/>`);
    case 'loafers':
      return svgDataUri(`<path d="M22 42h17l21 9v9H20V42z" fill="${c}"/><rect x="35" y="45" width="9" height="3.5" rx="1" fill="${a}"/><rect x="20" y="57" width="41" height="4" fill="#09090e"/>`);
    case 'sandals':
      return svgDataUri(`<rect x="18" y="55" width="44" height="6" rx="2" fill="${c}"/><path d="M30 55l12-10 12 10" fill="none" stroke="${a}" stroke-width="3.5" stroke-linecap="round"/>`);
    case 'low':
    default:
      return svgDataUri(`<path d="M22 40h17l21 10v10H20V40z" fill="${c}" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.2"/><rect x="20" y="57" width="41" height="4" fill="#09090e"/>`);
  }
}

export function getFullOutfitPreview(preset: FullOutfitPreset): string {
  const m = preset.outfitColor;
  const a = preset.outfitAccentColor;
  const p = preset.pantsColor;
  const s = preset.shoesColor;
  const lowerSvg =
    preset.pantsStyle === 'skirt'
      ? `<path d="M30 43h20l8 16H22z" fill="${p}"/>`
      : preset.pantsStyle === 'shorts'
        ? `<path d="M29 43h22l2 14H42l-2-7-2 7H27z" fill="${p}"/>`
        : `<path d="M29 43h22l2 24H42l-2-15-2 15H27z" fill="${p}"/>`;
  const bootsSvg =
    preset.shoesStyle === 'tall' || preset.shoesStyle === 'combat'
      ? `<rect x="26" y="61" width="9" height="10" rx="1.5" fill="${s}"/><rect x="45" y="61" width="9" height="10" rx="1.5" fill="${s}"/>`
      : `<rect x="26" y="66" width="10" height="5" rx="1.5" fill="${s}"/><rect x="44" y="66" width="10" height="5" rx="1.5" fill="${s}"/>`;
  return svgDataUri(
    `<path d="M24 18l10-5h12l10 5 6 14-6 3-4-9v18H28V26l-4 9-6-3z" fill="${m}"/><path d="M36 13l4 8 4-8" fill="none" stroke="${a}" stroke-width="1.8"/>${lowerSvg}${bootsSvg}`,
    '#11121d',
  );
}

export function getCharacterPresetPreview(preset: CharacterPreset): string {
  const skin = preset.skinColor;
  const hair = preset.hairColor;
  const eye = preset.eyeColor;
  const cloth = preset.outfitColor;
  const accent = preset.outfitAccentColor;
  const hairBack =
    preset.hairStyle === 3 || preset.hairStyle === 11
      ? `<path d="M25 22c0-9 7-15 15-15s15 6 15 15l2 26H23z" fill="${hair}"/>`
      : '';
  const crown =
    preset.hairStyle === 6 || preset.hairStyle === 7
      ? `<path d="M23 23l-3-7 8 2 4-9 8 5 7-7 3 8 8-2-3 9c-5-4-10-5-15-5s-11 2-17 6z" fill="${hair}"/>`
      : `<path d="M26 24c0-10 6-16 14-16s14 6 14 16c-4-4-9-6-14-6s-10 2-14 6z" fill="${hair}"/>`;
  const knightFur =
    preset.outfitId === 10
      ? `<ellipse cx="52" cy="41" rx="8" ry="5" fill="#3a3f48"/><polygon points="40,42 42,46 46,46 43,49 44,53 40,50 36,53 37,49 34,46 38,46" fill="${accent}"/>`
      : preset.outfitId === 11
        ? `<polygon points="27,40 34,47 40,40 46,47 53,40" fill="none" stroke="${cloth}" stroke-width="3"/>`
        : '';

  return svgDataUri(
    `${hairBack}<path d="M24 44c3-5 9-7 16-7s13 2 16 7l6 28H18z" fill="${cloth}" stroke="${accent}" stroke-width="1.2"/>${knightFur}<circle cx="40" cy="24" r="11" fill="${skin}"/>${crown}<circle cx="36" cy="24" r="1.9" fill="${eye}"/><circle cx="44" cy="24" r="1.9" fill="${eye}"/>`,
    '#121320',
  );
}
