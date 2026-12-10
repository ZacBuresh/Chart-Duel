-- Purge non-English tracks from public.tracks and clear current/upcoming
-- cached daily_clashes so they regenerate with the US / English-only pipeline.

-- 1. Remove rows in public.tracks with non-Anglophone ISRC country codes
--    or non-Latin scripts in title / artist / album_name.
DELETE FROM public.tracks
WHERE
  -- Non-Anglophone ISRC prefixes (keeps US/QM/QZ/QT/TC/GB/UK/CA/AU/NZ/IE/SE/NO/DK/NL/IS/BE/JM/ZA)
  UPPER(LEFT(COALESCE(isrc, ''), 2)) IN (
    'ES', 'MX', 'BR', 'CO', 'AR', 'CL', 'PE', 'VE', 'EC', 'UY', 'PY', 'BO',
    'CR', 'PA', 'DO', 'GT', 'HN', 'SV', 'NI', 'CU', 'PR', 'PT',
    'FR', 'DE', 'IT', 'PL', 'TR', 'RU', 'UA', 'RO', 'GR', 'HU', 'CZ', 'SK',
    'HR', 'RS', 'BG', 'LT', 'LV', 'EE', 'SI', 'BA', 'MK', 'AL', 'BY', 'KZ',
    'GE', 'AM', 'AZ',
    'KR', 'JP', 'CN', 'TW', 'HK', 'IN', 'PK', 'BD', 'LK', 'ID', 'TH', 'VN',
    'MY', 'PH', 'KH', 'LA', 'MM', 'MN', 'NP',
    'EG', 'SA', 'AE', 'LB', 'JO', 'KW', 'QA', 'BH', 'OM', 'IQ', 'SY', 'MA',
    'DZ', 'TN', 'IL', 'IR', 'NG', 'GH', 'KE', 'TZ', 'SN', 'CI', 'CM', 'CD',
    'AO', 'MZ', 'ET'
  )
  -- Non-Latin scripts (Greek, Cyrillic, Hebrew, Arabic, South/SE Asian, CJK, Hangul, Kana)
  OR title ~ '[\u0370-\u03FF\u0400-\u052F\u0590-\u05FF\u0600-\u06FF\u0900-\u0DFF\u0E00-\u0E7F\u3000-\u30FF\u3130-\u318F\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]'
  OR artist ~ '[\u0370-\u03FF\u0400-\u052F\u0590-\u05FF\u0600-\u06FF\u0900-\u0DFF\u0E00-\u0E7F\u3000-\u30FF\u3130-\u318F\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]'
  OR COALESCE(album_name, '') ~ '[\u0370-\u03FF\u0400-\u052F\u0590-\u05FF\u0600-\u06FF\u0900-\u0DFF\u0E00-\u0E7F\u3000-\u30FF\u3130-\u318F\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]'
  -- Spanish inverted punctuation in titles
  OR title ~ '[¿¡]';

-- 2. Clear current and upcoming cached daily_clashes so they immediately
--    regenerate with English-only tracks.
DELETE FROM public.daily_clashes
WHERE play_date >= CURRENT_DATE - INTERVAL '1 day';
