import type { EquipmentSlot, ItemView } from '../../contracts/equipment';
import type { PlayerClass } from '../../contracts/game';

type IconKind = EquipmentSlot | 'hat' | 'robe' | 'staff' | 'spear' | 'heal' | 'mana' | 'speed' | 'repair' | 'consumable';

function iconKind(slot: EquipmentSlot | undefined, item: ItemView | null | undefined, playerClass: PlayerClass): IconKind {
  const definition = item?.definition;
  if (definition?.effect) return definition.effect;
  const equipmentSlot = definition?.slot ?? slot;
  const mage = definition ? definition.classes.includes('mage') && !definition.classes.includes('warrior') : playerClass === 'mage';
  if (equipmentSlot === 'head' && mage) return 'hat';
  if (equipmentSlot === 'chest' && mage) return 'robe';
  if (equipmentSlot === 'weapon' && definition?.visual?.modelStyle === 'spear') return 'spear';
  if (equipmentSlot === 'weapon' && mage) return 'staff';
  return equipmentSlot ?? 'consumable';
}

/** Ícones vetoriais locais: cores do catálogo, silhuetas legíveis também em espaços vazios. */
export function ItemIcon({ item, slot, playerClass, size = 52 }: {
  item?: ItemView | null;
  slot?: EquipmentSlot;
  playerClass: PlayerClass;
  size?: number;
}) {
  const kind = iconKind(slot, item, playerClass);
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="#101b20" strokeWidth="1.5" strokeLinejoin="round"
      aria-hidden="true" focusable="false" data-item-icon={kind}
      style={{ color: item?.definition.color ?? '#81928c', opacity: item ? 1 : .45 }}>
      {kind === 'head' && <>
        <path d="M9 22 12 10 24 5 36 10 39 22 35 38 26 42 26 28H22V42L13 38Z" fill="currentColor" />
        <path d="M12 10 24 5V23L9 22Z" fill="#dbe2e1" fillOpacity=".5" />
        <path d="M12 24 21 26V31L14 29ZM36 24 27 26V31L34 29Z" fill="#101b20" />
        <path d="M24 7V21M14 17 22 15M34 17 26 15" stroke="#e0e7e4" strokeOpacity=".6" />
      </>}
      {kind === 'hat' && <>
        <path d="M5 35 10 30H37L44 36 34 41H14Z" fill="currentColor" />
        <path d="M12 31 21 8 34 5 28 13 36 32 25 35Z" fill="currentColor" />
        <path d="M21 8 34 5 28 13 25 32 12 31Z" fill="#cdc3ec" fillOpacity=".35" />
        <path d="M14 27 25 30 33 27 35 32 25 35 12 31Z" fill="#c59b54" />
        <path d="m24 19 2 3-2 3-2-3Z" fill="#e6d9a5" stroke="none" />
      </>}
      {kind === 'chest' && <>
        <path d="M15 7 20 11H28L33 7 43 13 39 23 34 21 36 39 24 43 12 39 14 21 9 23 5 13Z" fill="currentColor" />
        <path d="M15 7 20 11H24V36L12 39 14 21 9 23 5 13Z" fill="#dbe2e1" fillOpacity=".38" />
        <path d="M15 16 24 19 33 16M24 19V35M14 33 24 36 34 33" stroke="#dce6e4" strokeOpacity=".65" />
        <path d="M12 38 24 41 36 38" stroke="#c59b54" strokeWidth="3" />
      </>}
      {kind === 'robe' && <>
        <path d="M17 7 24 11 31 7 41 15 36 25 31 22 38 41 24 44 10 41 17 22 12 25 7 15Z" fill="currentColor" />
        <path d="M17 7 24 11V43L10 41 17 22 12 25 7 15Z" fill="#d0bfe9" fillOpacity=".35" />
        <path d="m17 7 7 14 7-14M24 22V41M14 38 18 28M34 38 30 28" stroke="#d4c4ed" strokeOpacity=".55" />
        <path d="M16 23H32" stroke="#c59b54" strokeWidth="4" />
        <path d="m24 21 3 3-3 3-3-3Z" fill="#e9c77b" />
      </>}
      {kind === 'legs' && <>
        <path d="M12 7H36L34 24 33 42H23L21 26 18 42H8L11 23Z" fill="currentColor" />
        <path d="M12 7H24L21 26 18 42H8L11 23Z" fill="#dbe2e1" fillOpacity=".4" />
        <path d="M12 8H36M10 29H19M24 29H34" stroke="#c59b54" strokeWidth="3" />
        <path d="M23 13 21 26" stroke="#e0e7e4" strokeOpacity=".6" />
      </>}
      {kind === 'boots' && <>
        <path d="M26 6H40L38 27 44 33V39H23V31L27 25Z" fill="currentColor" />
        <path d="M8 10H23L21 31 28 36V43H4V35L9 29Z" fill="currentColor" />
        <path d="M8 10H15L14 29 7 36 4 35 9 29ZM26 6H32L31 26 25 32 23 31 27 25Z" fill="#e0e7e4" fillOpacity=".4" stroke="none" />
        <path d="M8 17H23M26 13H40" stroke="#c59b54" strokeWidth="3" />
        <path d="M4 41H28M23 37H44" stroke="#d2b77d" strokeWidth="2.5" />
      </>}
      {kind === 'weapon' && <>
        {item?.definition.id === 'axe-battle' ? <>
          <path d="M21 43V12" stroke={item.definition.visual?.gripColor ?? '#b5773f'} strokeWidth="7" />
          <path d="M24 7 37 3 43 12 38 20 24 18 18 12Z" fill="currentColor" />
          <path d="M24 9 37 6 40 12 36 16 25 15Z" fill="#e4ecef" fillOpacity=".75" stroke="none" />
          <path d="M21 35H9V41H21Z" fill="#c59b54" />
        </> : <>
          <path d="m38 4 6 1-1 7-21 22-8-8Z" fill="currentColor" />
          <path d="M38 4 40 8 18 30 14 26Z" fill="#e0e7e4" fillOpacity=".8" stroke="none" />
          <path d="m14 27 7 7-11 10-6-6Z" fill={item?.definition.visual?.gripColor ?? '#785639'} />
          <path d="m8 23 17 17 4-4-17-17Z" fill="#c59b54" />
          <path d="m5 36 7 7-5 3-5-5Z" fill="#d8b66e" />
        </>}
      </>}
      {kind === 'spear' && <g transform="rotate(45 24 24)">
        <path d="M24 44V14" stroke="#8b633e" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M24 40V30" stroke={item?.definition.visual?.gripColor ?? '#7a5230'} strokeWidth="5.5" strokeLinecap="round" />
        <path d="M24 2 30 14 24 19 18 14Z" fill="currentColor" />
        <path d="M24 5v12" stroke="#e0e7e4" strokeOpacity=".55" />
      </g>}
      {kind === 'staff' && <>
        <path d="m30 15 5 4-23 26-5-4Z" fill="#8b633e" />
        <path d="m9 40 22-24" stroke="#dfc08e" strokeWidth="2" />
        <path d="m23 10 8 2 7 9 7-11-7-8Z" fill="#c59b54" />
        <path d="m31 3 10 1 1 10-10 7-7-10Z" fill="currentColor" />
        <path d="m31 3 1 18 4-12Z" fill="#e6f7ff" fillOpacity=".65" stroke="none" />
        <path d="M17 7H22M19.5 4.5V9.5" stroke="#a9d9fa" />
      </>}
      {kind === 'shield' && <>
        <path d="M24 4 41 11 39 29 32 39 24 45 16 39 9 29 7 11Z" fill="currentColor" />
        <path d="M24 8 36 13 34 28 29 35 24 39 19 35 14 28 12 13Z" fill="#687e83" />
        <path d="M24 8V39L19 35 14 28 12 13Z" fill="#cbd8d7" fillOpacity=".45" stroke="none" />
        <path d="M24 15V31M17 22H31" stroke="#e1c98f" strokeWidth="3" />
      </>}
      {kind === 'ring' && <>
        <path d="M37 28a13 13 0 1 1-26 0 13 13 0 0 1 26 0Z" stroke="currentColor" strokeWidth="6" />
        <path d="M15 34a10 10 0 0 1 0-13" stroke="#f6daa0" strokeWidth="2" strokeLinecap="round" />
        <path d="m16 11 4-6H28L32 11 24 21Z" fill="currentColor" />
        <path d="M20 5H28L30 11 24 18 18 11Z" fill="#92c9b6" />
        <path d="m20 5 4 13V11Z" fill="#d8f4e6" stroke="none" />
      </>}
      {kind === 'necklace' && <>
        <path d="M11 7C2 24 13 33 24 36 35 33 46 24 37 7" stroke="#c59b54" strokeWidth="3" />
        <path d="M11 7C8 24 17 27 24 30 31 27 40 24 37 7" stroke="#e7cf91" strokeWidth="1.5" />
        <path d="m24 26 9 10-9 10-9-10Z" fill="#c59b54" />
        <path d="m24 29 6 7-6 7-6-7Z" fill="currentColor" />
        <path d="m24 29-6 7 6 7Z" fill="#e6f7ff" fillOpacity=".5" stroke="none" />
      </>}
      {(kind === 'heal' || kind === 'mana' || kind === 'speed' || kind === 'consumable') && <>
        <path d="M18 5H30V10H18Z" fill="#b59364" />
        <path d="M18 10H30V19L37 26 39 38 33 44H15L9 38 11 26 18 19Z" fill="#8eb0ad" fillOpacity=".22" stroke="#b2c9c4" />
        <path d="M12 29H36L37 37 32 42H16L11 37Z" fill="currentColor" />
        <path d="M16 25 21 20V13" stroke="#e6f4ec" strokeWidth="2" strokeLinecap="round" />
        {kind === 'heal' && <path d="M24 31V39M20 35H28" stroke="#ffe9d6" strokeWidth="2.5" />}
        {kind === 'mana' && <path d="m25 30-5 6h4l-1 4 5-6h-4Z" fill="#e3f1ff" stroke="none" />}
        {kind === 'speed' && <path d="M20 30h4v5l5 1.5V40h-5l-1-1.5h-1V40h-2Z" fill="#ffe8a3" stroke="none" />}
      </>}
      {kind === 'repair' && <>
        <path d="M15 17V10H33V17" stroke="#ccb47d" strokeWidth="3" />
        <path d="M6 17H42V41H6Z" fill="#715640" />
        <path d="M6 17H42V26L24 31 6 26Z" fill="currentColor" />
        <path d="M20 25H28V34H20Z" fill="#d9c18c" />
        <path d="m33 6 4 4-7 7-4-4Z" fill="#cbd4d2" />
        <path d="m24 12 5 5-4 4-5-5Z" fill="#cbd4d2" />
      </>}
    </svg>
  );
}
