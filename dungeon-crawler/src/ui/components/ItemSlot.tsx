import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import type { ButtonBaseProps } from '@mui/material/ButtonBase';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { BonusStat, EquipmentSlot, ItemView } from '../../contracts/equipment';
import type { PlayerClass } from '../../contracts/game';
import { ItemIcon } from './ItemIcon';
import { SPEED_POTION_EFFECT } from '../../items/catalog';

const BONUS_LABELS: Record<BonusStat, string> = {
  damage: 'Dano', health: 'Vida máxima', resource: 'Mana máxima', movement: 'Movimento',
  attackSpeed: 'Velocidade de ataque', precision: 'Precisão',
};
const BONUS_STATS: readonly BonusStat[] = ['damage', 'health', 'resource', 'movement', 'attackSpeed', 'precision'];
const number = (value: number) => Number(value.toFixed(2)).toLocaleString('pt-BR');
const percent = (value: number) => `${number(value * 100)}%`;

function Stat({ label, value }: { label: string; value: string }) {
  return <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 3 }}>
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>{label}</Typography>
    <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right' }}>{value}</Typography>
  </Stack>;
}

function ItemDetails({ item, label, hint }: { item?: ItemView | null; label: string; hint?: string }) {
  if (!item) return <Box data-item-tooltip="empty">
    <Typography sx={{ fontWeight: 700 }}>{label}</Typography>
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>Espaço vazio</Typography>
    {hint && <Typography variant="caption">{hint}</Typography>}
  </Box>;

  const d = item.definition, broken = item.durability === 0, efficiency = broken ? .5 : 1;
  return <Stack spacing={.65} data-item-tooltip={d.id}>
    <Typography sx={{ color: 'primary.light', fontWeight: 700 }}>{d.name}</Typography>
    <Typography variant="caption" sx={{ color: 'text.secondary', pb: .75, borderBottom: '1px solid', borderColor: 'divider' }}>{label}</Typography>
    {broken && <Typography variant="body2" sx={{ color: 'error.main', fontWeight: 700 }}>Quebrado · atributos reduzidos em 50%</Typography>}
    {d.weapon && <>
      <Stat label="Dano" value={number(d.weapon.damage * efficiency)} />
      <Stat label="Intervalo de ataque" value={`${number(d.weapon.interval / efficiency)} s`} />
      <Stat label="Custo por ataque" value={`${d.weapon.cost} ${d.weapon.kind === 'projectile' ? 'mana' : 'stamina'}`} />
      <Stat label="Chance de crítico" value={percent(d.weapon.precision * efficiency)} />
      <Stat label="Alcance" value={`${number(d.weapon.range)} m`} />
      {d.weapon.speed !== undefined && <Stat label="Velocidade do projétil" value={`${number(d.weapon.speed)} m/s`} />}
    </>}
    {d.protection !== undefined && <Stat label="Proteção" value={percent(d.protection * efficiency)} />}
    {d.block !== undefined && <Stat label="Bloqueio" value={percent(d.block * efficiency)} />}
    {BONUS_STATS.map(stat => {
      const value = d.bonuses?.[stat];
      return value === undefined ? null : <Stat key={stat} label={BONUS_LABELS[stat]} value={`+${percent(value * efficiency)}`} />;
    })}
    {d.ability && <Box sx={{ borderTop: '1px solid', borderColor: 'divider', pt: .75 }}>
      <Typography variant="body2" sx={{ color: 'primary.light' }}>F · +{percent(d.ability.bonus * efficiency)} de {d.ability.stat === 'damage' ? 'dano' : 'movimento'}</Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>Duração {d.ability.duration} s · Recarga {d.ability.cooldown} s</Typography>
    </Box>}
    {item.durability !== null && <Stat label="Durabilidade" value={`${item.durability} / ${d.durability}`} />}
    {(d.weapon || d.ability) && <Stat label="Recarga atual" value={`${number(item.cooldown)} s`} />}
    {d.effect && <>
      <Typography variant="body2">{d.effect === 'heal' ? 'Recupera até 25 de vida.' : d.effect === 'mana' ? 'Recupera até 40 de mana.' : d.effect === 'speed' ? `Aumenta o movimento em +${percent(SPEED_POTION_EFFECT.bonus)} por ${SPEED_POTION_EFFECT.duration} s.` : 'Restaura 100% da durabilidade de um equipamento à escolha.'}</Typography>
      <Stat label="Quantidade" value={`${item.quantity} / 5`} />
    </>}
    {hint && <Typography variant="caption" sx={{ color: 'primary.light', pt: .5 }}>{hint}</Typography>}
  </Stack>;
}

interface ItemSlotProps extends Omit<ButtonBaseProps, 'children' | 'sx'> {
  item?: ItemView | null;
  slot?: EquipmentSlot;
  playerClass: PlayerClass;
  label: string;
  hint?: string;
  shortcut?: string;
  compact?: boolean;
  unavailable?: boolean;
}

/** O espaço permanece focável quando a ação está indisponível, para consultar o tooltip. */
export function ItemSlot({ item, slot, playerClass, label, hint, shortcut, compact = false, unavailable = false, onClick, ...buttonProps }: ItemSlotProps) {
  const broken = item?.durability === 0;
  const durability = item?.durability;
  const maximum = item?.definition.durability;
  const low = durability !== null && durability !== undefined && maximum !== undefined && durability / maximum <= .25;
  const durabilityColor = broken ? 'error.main' : low ? 'warning.main' : 'success.main';
  return <Tooltip describeChild arrow placement="right" enterDelay={180} enterTouchDelay={350}
    title={<ItemDetails item={item} label={label} hint={hint} />}
    slotProps={{ tooltip: { sx: { bgcolor: '#101d19', border: '1px solid', borderColor: 'divider', p: 1.75, maxWidth: 320, boxShadow: '0 8px 28px #0009' } }, arrow: { sx: { color: '#101d19' } } }}>
    <ButtonBase {...buttonProps} type="button" aria-label={`${label}: ${item?.definition.name ?? 'vazio'}${broken ? ', quebrado' : ''}`}
      aria-disabled={unavailable || undefined} onClick={event => { if (!unavailable) onClick?.(event); }}
      sx={{
        width: compact ? 48 : 76, height: compact ? 48 : 76, position: 'relative', borderRadius: 1.25,
        border: '1px solid', borderColor: broken ? 'error.main' : item ? '#65715b' : 'divider', borderStyle: item ? 'solid' : 'dashed',
        background: item ? 'radial-gradient(ellipse at 50% 30%, #33463b, #111e1a)' : '#0e1916',
        boxShadow: item ? 'inset 0 1px 0 #ffffff0d, 0 3px 8px #0004' : 'none',
        transition: 'border-color .15s, background-color .15s', cursor: unavailable ? 'default' : 'pointer',
        '&:hover, &.Mui-focusVisible': { borderColor: 'primary.main', outline: '2px solid #e3ad633d', outlineOffset: 2 },
      }}>
      <ItemIcon item={item} slot={slot} playerClass={playerClass} size={compact ? 34 : 54} />
      {shortcut && <Box component="span" sx={{ position: 'absolute', top: 3, left: 5, fontSize: 10, fontWeight: 700, color: 'text.secondary', lineHeight: 1 }}>{shortcut}</Box>}
      {item?.definition.category === 'consumable' && <Box component="span" sx={{ position: 'absolute', bottom: 5, right: 5, fontSize: 11, fontWeight: 700, color: 'text.primary', bgcolor: '#0d1814e6', borderRadius: .5, px: .5, lineHeight: 1.4 }}>×{item.quantity}</Box>}
      {broken && <Box component="span" aria-hidden sx={{ position: 'absolute', top: 3, right: 5, color: 'error.main', fontSize: 16, fontWeight: 800 }}>!</Box>}
      {durability !== null && durability !== undefined && maximum !== undefined && <Box role="progressbar" aria-label="Durabilidade" aria-valuenow={durability} aria-valuemin={0} aria-valuemax={maximum}
        sx={{ position: 'absolute', bottom: 4, left: 6, right: 6, height: 3, borderRadius: 1, bgcolor: '#080f0d' }}>
        <Box sx={{ height: '100%', width: `${durability / maximum * 100}%`, bgcolor: durabilityColor, borderRadius: 1 }} />
      </Box>}
    </ButtonBase>
  </Tooltip>;
}
