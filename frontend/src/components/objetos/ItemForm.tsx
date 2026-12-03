import { useState } from 'react';
import { z } from 'zod';
import type { Tienda } from '../../interfaces';
import type { CreateItemData, ItemPublic, ObjetoPublico } from '../../services/item.service';
import './items.css';

export interface ItemFormProps {
  objeto?: ItemPublic | ObjetoPublico;
  tiendas: Tienda[];
  onGuardar: (datos: CreateItemData) => Promise<void> | void;
  onCancelar: () => void;
}

interface ItemFormData {
  nombre: string;
  descripcion: string;
  tipoObjeto: string;
  valor: string;
  nivelObjeto: string;
  idTienda: string;
  posicion: string;
}

type Errors = Partial<Record<keyof ItemFormData, string>>;

const valorInvalido = 'Ingresá un valor entero mayor o igual a cero.';
const nivelInvalido = 'Ingresá un nivel entero mayor o igual a uno.';
const posicionInvalida = 'Ingresá una posición entera mayor o igual a cero.';

// Los inputs entregan texto: el esquema valida y convierte los numéricos.
const objetoSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, 'El nombre es obligatorio.')
    .max(100, 'No puede superar 100 caracteres.'),
  descripcion: z.string().trim().min(1, 'La descripción es obligatoria.'),
  tipoObjeto: z
    .string()
    .trim()
    .min(1, 'El tipo es obligatorio.')
    .max(50, 'No puede superar 50 caracteres.'),
  valor: z.coerce.number({ error: valorInvalido }).int(valorInvalido).min(0, valorInvalido),
  nivelObjeto: z.coerce.number({ error: nivelInvalido }).int(nivelInvalido).min(1, nivelInvalido),
  posicion: z.coerce
    .number({ error: posicionInvalida })
    .int(posicionInvalida)
    .min(0, posicionInvalida),
});

const emptyForm: ItemFormData = {
  nombre: '',
  descripcion: '',
  tipoObjeto: '',
  valor: '0',
  nivelObjeto: '1',
  idTienda: '',
  posicion: '0',
};

export function ItemForm(props: ItemFormProps) {
  return <ItemFormBody key={props.objeto?.idObjeto ?? 'nuevo'} {...props} />;
}

function ItemFormBody({ objeto, tiendas, onGuardar, onCancelar }: ItemFormProps) {
  const [form, setForm] = useState<ItemFormData>(() =>
    objeto
      ? {
          nombre: objeto.nombre,
          descripcion: objeto.descripcion,
          tipoObjeto: objeto.tipoObjeto,
          valor: String(objeto.valor),
          nivelObjeto: String(objeto.nivelObjeto),
          idTienda: objeto.idTienda === null ? '' : String(objeto.idTienda),
          posicion: String(objeto.posicion),
        }
      : emptyForm,
  );
  const [esUnico, setEsUnico] = useState<boolean>(() =>
    objeto ? (objeto.esUnico ?? false) : false,
  );
  const [errores, setErrores] = useState<Errors>({});
  const [guardando, setGuardando] = useState(false);

  function handleChange(campo: keyof ItemFormData, valor: string): void {
    setForm((actual) => ({ ...actual, [campo]: valor }));
    setErrores((actuales) => ({ ...actuales, [campo]: undefined }));
  }

  async function handleSubmit(evento: React.FormEvent): Promise<void> {
    evento.preventDefault();
    const validacion = objetoSchema.safeParse(form);
    if (!validacion.success) {
      const errs: Errors = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0] as keyof ItemFormData;
        if (campo && !errs[campo]) errs[campo] = issue.message;
      }
      setErrores(errs);
      return;
    }

    setGuardando(true);
    try {
      await onGuardar({
        ...validacion.data,
        esUnico,
        idTienda: form.idTienda ? Number(form.idTienda) : null,
      });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form className="objeto-formulario" onSubmit={(evento) => void handleSubmit(evento)} noValidate>
      <h2>{objeto ? 'Editar objeto' : 'Nuevo objeto'}</h2>

      <FormField label="Nombre" error={errores.nombre}>
        <input
          value={form.nombre}
          onChange={(e) => handleChange('nombre', e.target.value)}
          disabled={guardando}
        />
      </FormField>

      <FormField label="Descripción" error={errores.descripcion}>
        <textarea
          rows={4}
          value={form.descripcion}
          onChange={(e) => handleChange('descripcion', e.target.value)}
          disabled={guardando}
        />
      </FormField>

      <FormField label="Tipo" error={errores.tipoObjeto}>
        <input
          value={form.tipoObjeto}
          onChange={(e) => handleChange('tipoObjeto', e.target.value)}
          placeholder="Arma, armadura, poción..."
          disabled={guardando}
        />
      </FormField>

      <div
        className="form-group"
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.5rem 0' }}
      >
        <input
          id="esUnicoCheck"
          type="checkbox"
          checked={esUnico}
          onChange={(e) => setEsUnico(e.target.checked)}
          disabled={guardando}
        />
        <label htmlFor="esUnicoCheck" style={{ fontWeight: 600, cursor: 'pointer' }}>
          Objeto Único (solo puede existir una vez por personaje / partida)
        </label>
      </div>

      <div className="objeto-campos-numericos">
        <FormField label="Valor" error={errores.valor}>
          <input
            type="number"
            min="0"
            step="0.01"
            value={form.valor}
            onChange={(e) => handleChange('valor', e.target.value)}
            disabled={guardando}
          />
        </FormField>
        <FormField label="Nivel" error={errores.nivelObjeto}>
          <input
            type="number"
            min="0"
            step="1"
            value={form.nivelObjeto}
            onChange={(e) => handleChange('nivelObjeto', e.target.value)}
            disabled={guardando}
          />
        </FormField>
        <FormField label="Posición" error={errores.posicion}>
          <input
            type="number"
            min="0"
            step="1"
            value={form.posicion}
            onChange={(e) => handleChange('posicion', e.target.value)}
            disabled={guardando}
          />
        </FormField>
      </div>
      <div
        style={{
          margin: '0.25rem 0 0.75rem 0',
          fontSize: '0.8rem',
          color: 'var(--text-muted)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          flexWrap: 'wrap',
        }}
      >
        <span>💡 Progresión RPG: +25% de valor por nivel superior.</span>
        {Number(form.nivelObjeto) > (objeto?.nivelObjeto ?? 1) && (
          <button
            type="button"
            className="btn-secondary"
            style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
            onClick={() => {
              const nivelActual = Number(form.nivelObjeto) || 1;
              const nivelBase = objeto?.nivelObjeto ?? 1;
              const valorBase = objeto?.valor ?? (Number(form.valor) || 0);
              if (nivelActual > nivelBase && valorBase > 0) {
                const nuevoValor = Math.round(valorBase * (1 + (nivelActual - nivelBase) * 0.25));
                handleChange('valor', String(nuevoValor));
              }
            }}
          >
            ⚡ Calcular valor para Nivel {form.nivelObjeto} (+
            {(Number(form.nivelObjeto) - (objeto?.nivelObjeto ?? 1)) * 25}%)
          </button>
        )}
      </div>

      <FormField label="Tienda (opcional)">
        <select
          value={form.idTienda}
          onChange={(e) => handleChange('idTienda', e.target.value)}
          disabled={guardando}
        >
          <option value="">Sin tienda</option>
          {tiendas.map((tienda) => (
            <option key={tienda.idTienda} value={tienda.idTienda}>
              {tienda.nombre}
            </option>
          ))}
        </select>
      </FormField>

      <div className="form-actions">
        <button className="btn-primary" type="submit" disabled={guardando}>
          {guardando ? 'Guardando...' : 'Guardar'}
        </button>
        <button className="btn-secondary" type="button" onClick={onCancelar} disabled={guardando}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function FormField({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="form-group">
      <span>{label}</span>
      {children}
      {error && <span className="campo-error">{error}</span>}
    </label>
  );
}
