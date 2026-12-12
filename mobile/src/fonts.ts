import { StyleSheet, Text, TextInput } from 'react-native';
import {
  Mulish_400Regular,
  Mulish_600SemiBold,
  Mulish_700Bold,
  Mulish_800ExtraBold
} from '@expo-google-fonts/mulish';

export const FONT_MAP = {
  Mulish_400Regular,
  Mulish_600SemiBold,
  Mulish_700Bold,
  Mulish_800ExtraBold
};

/** Mulish tidak punya varian variabel, jadi tiap bobot harus menunjuk file sendiri. */
const KELUARGA: Record<string, string> = {
  '100': 'Mulish_400Regular',
  '200': 'Mulish_400Regular',
  '300': 'Mulish_400Regular',
  '400': 'Mulish_400Regular',
  normal: 'Mulish_400Regular',
  '500': 'Mulish_600SemiBold',
  '600': 'Mulish_600SemiBold',
  '700': 'Mulish_700Bold',
  bold: 'Mulish_700Bold',
  '800': 'Mulish_800ExtraBold',
  '900': 'Mulish_800ExtraBold'
};

function gayaFont(style: unknown) {
  const flat = (StyleSheet.flatten(style as never) ?? {}) as { fontWeight?: string; fontFamily?: string };
  if (flat.fontFamily) return style; // style yang sudah menyebut font sendiri dibiarkan
  const keluarga = KELUARGA[String(flat.fontWeight ?? '400')] ?? KELUARGA['400'];
  // fontWeight dibuang supaya sistem tidak menebalkan huruf secara sintetis (hasilnya jelek).
  return [style, { fontFamily: keluarga, fontWeight: 'normal' as const }];
}

/**
 * Pakai Mulish untuk seluruh teks app, dengan file bobot yang benar.
 * Dipanggil sekali saat modul dimuat.
 */
function tambal(komponen: unknown) {
  const c = komponen as { render?: (props: any, ref: any) => unknown };
  if (typeof c.render !== 'function') return;
  const asli = c.render;
  c.render = function (props: any, ref: any) {
    return asli.call(this, { ...props, style: gayaFont(props?.style) }, ref);
  };
}

tambal(Text);
tambal(TextInput);
