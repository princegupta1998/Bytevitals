import * as React from "react";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { cn } from "@/lib/utils";

/**
 * Compact form fields used by every dialog. They're plain, uncontrolled
 * inputs (FormData is read by the server action), so they work inside
 * both server and client components.
 */

type Common = { name: string; label: string; hint?: string; className?: string; required?: boolean };
type Opt = string | { value: string; label: string };

export function FormGrid({ children, cols = 2 }: { children: React.ReactNode; cols?: 2 | 3 }) {
  return <div className={cn("grid grid-cols-1 gap-4", cols === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>{children}</div>;
}

export function TextField({
  name,
  label,
  hint,
  className,
  required,
  defaultValue,
  type = "text",
  placeholder,
  list,
}: Common & { defaultValue?: string | number | null; type?: string; placeholder?: string; list?: string }) {
  return (
    <Field label={required ? `${label} *` : label} htmlFor={`f-${name}`} hint={hint} className={className}>
      <Input id={`f-${name}`} name={name} type={type} required={required} placeholder={placeholder} defaultValue={defaultValue ?? ""} list={list} />
    </Field>
  );
}

export function AreaField({ name, label, hint, className, required, defaultValue, rows = 3, placeholder }: Common & { defaultValue?: string | null; rows?: number; placeholder?: string }) {
  return (
    <Field label={required ? `${label} *` : label} htmlFor={`f-${name}`} hint={hint} className={className}>
      <Textarea id={`f-${name}`} name={name} rows={rows} required={required} placeholder={placeholder} defaultValue={defaultValue ?? ""} />
    </Field>
  );
}

export function MoneyField({ name, label, hint, className, required, defaultValue, placeholder = "0" }: Common & { defaultValue?: number | null; placeholder?: string }) {
  return (
    <Field label={required ? `${label} *` : label} htmlFor={`f-${name}`} hint={hint} className={className}>
      <Input
        id={`f-${name}`}
        name={name}
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        required={required}
        placeholder={placeholder}
        defaultValue={defaultValue ?? ""}
      />
    </Field>
  );
}

export function NumberField({ name, label, hint, className, required, defaultValue, min, max, step = "1" }: Common & { defaultValue?: number | null; min?: number; max?: number; step?: string }) {
  return (
    <Field label={required ? `${label} *` : label} htmlFor={`f-${name}`} hint={hint} className={className}>
      <Input id={`f-${name}`} name={name} type="number" step={step} min={min} max={max} required={required} defaultValue={defaultValue ?? ""} />
    </Field>
  );
}

export function DateField({ name, label, hint, className, required, defaultValue }: Common & { defaultValue?: string | null }) {
  return (
    <Field label={required ? `${label} *` : label} htmlFor={`f-${name}`} hint={hint} className={className}>
      <Input id={`f-${name}`} name={name} type="date" required={required} defaultValue={defaultValue ?? ""} />
    </Field>
  );
}

export function SelectField({
  name,
  label,
  hint,
  className,
  required,
  defaultValue,
  options,
  placeholder,
}: Common & { defaultValue?: string | null; options: readonly Opt[]; placeholder?: string }) {
  return (
    <Field label={required ? `${label} *` : label} htmlFor={`f-${name}`} hint={hint} className={className}>
      <Select id={`f-${name}`} name={name} required={required} defaultValue={defaultValue ?? ""}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => {
          const v = typeof o === "string" ? o : o.value;
          const l = typeof o === "string" ? o : o.label;
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </Select>
    </Field>
  );
}

export function CheckField({ name, label, hint, defaultChecked, className }: { name: string; label: string; hint?: string; defaultChecked?: boolean; className?: string }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2.5 rounded-md border border-zinc-200 px-3 py-2.5 text-sm", className)}>
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 h-4 w-4 rounded border-zinc-300 accent-indigo-600" />
      <span>
        <span className="font-medium text-zinc-800">{label}</span>
        {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
      </span>
    </label>
  );
}

/** <datalist> for free-text fields with suggestions. */
export function Suggestions({ id, values }: { id: string; values: readonly string[] }) {
  return (
    <datalist id={id}>
      {values.map((v) => (
        <option key={v} value={v} />
      ))}
    </datalist>
  );
}
