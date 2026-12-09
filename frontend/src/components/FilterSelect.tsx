import { Dropdown, Label } from '@heroui/react'
import { Check, ChevronDown } from 'lucide-react'

export type FilterOption = { value: string; label: string }

/**
 * Filter pill with a styled menu, replacing a native <select> whose option list
 * the browser draws and we cannot style. Keyboard and screen readers work through
 * the HeroUI (React Aria) menu.
 */
export default function FilterSelect({
  label,
  value,
  options,
  onChange,
  className = '',
}: {
  label: string
  value: string
  options: FilterOption[]
  onChange: (value: string) => void
  className?: string
}) {
  const current = options.find((option) => option.value === value) ?? options[0]
  const idOf = (option: FilterOption) => option.value || '__all'

  return (
    <Dropdown>
      <Dropdown.Trigger className={`kh-fsel ${className}`.trim()} aria-label={`${label}: ${current?.label ?? ''}`}>
        <span className="kh-fsel-label">{label}</span>
        <span className="kh-fsel-value">{current?.label}</span>
        <ChevronDown size={15} strokeWidth={2} aria-hidden className="kh-fsel-caret" />
      </Dropdown.Trigger>
      <Dropdown.Popover placement="bottom start" className="kh-fsel-popover">
        <Dropdown.Menu aria-label={label} className="kh-fsel-list">
          {options.map((option) => (
            <Dropdown.Item
              key={idOf(option)}
              id={idOf(option)}
              textValue={option.label}
              onAction={() => onChange(option.value)}
              className={option.value === value ? 'is-current' : undefined}
            >
              <Label>{option.label}</Label>
              {option.value === value ? <Check size={16} strokeWidth={2.2} aria-hidden className="kh-fsel-check" /> : null}
            </Dropdown.Item>
          ))}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  )
}
