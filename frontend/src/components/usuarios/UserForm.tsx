import { useState } from "react";
import { z } from 'zod';
import type { Usuario } from '../../interfaces';
import './users.css';

export type UserFormData = Omit<
  Usuario,
  'idUsuario'
> & {
  idUsuario?: number;
  contrasena?: string;
};

export interface UserFormProps {
  usuario?: Usuario;
  onGuardar: (usuario: UserFormData) => Promise<void> | void;
  onCancelar: () => void;
}

type Errors = Partial<Record<keyof UserFormData, string>>;

const camposBase = {
  nombreUsuario: z
    .string()
    .trim()
    .min(1, 'El nombre de usuario es obligatorio.')
    .min(2, 'Debe tener al menos 2 caracteres.')
    .max(50, 'El nombre de usuario no puede superar los 50 caracteres.'),
  nickname: z
    .string()
    .trim()
    .min(1, 'El nickname es obligatorio.')
    .min(3, 'El nickname debe tener al menos 3 caracteres.')
    .max(50, 'El nickname no puede superar los 50 caracteres.'),
  imagen: z.string().trim().max(255, 'La URL de la imagen no puede superar los 255 caracteres.'),
};
const contrasenaMax = 'La contraseña no puede superar los 100 caracteres.';
const contrasenaMin = 'La contraseña debe tener al menos 6 caracteres.';

// Alta: la contraseña es obligatoria.
const usuarioNuevoSchema = z.object({
  ...camposBase,
  contrasena: z.string().min(1, 'La contraseña es obligatoria.').min(6, contrasenaMin).max(100, contrasenaMax),
});
// Edición: vacía significa "mantener la actual".
const usuarioEditadoSchema = z.object({
  ...camposBase,
  contrasena: z.string().max(100, contrasenaMax).refine((v) => v === '' || v.length >= 6, contrasenaMin),
});

const initialForm: UserFormData = {
  nombreUsuario: "",
  contrasena: "",
  imagen: "",
  nickname: "",
};

export function UserForm(props: UserFormProps) {
  // La key por id reinicia el formulario al cambiar de usuario.
  return <UserFormBody key={props.usuario?.idUsuario ?? 'nuevo'} {...props} />;
}

function UserFormBody({
  usuario,
  onGuardar,
  onCancelar,
}: UserFormProps) {
  const isEditing = Boolean(usuario);

  const [form, setForm] = useState<UserFormData>(() => usuario ? { ...usuario, contrasena: '' } : initialForm);
  const [errores, setErrores] = useState<Errors>({});
  const [guardando, setGuardando] = useState(false);
  const [errorServidor, setErrorServidor] = useState('');

  const handleChange = (campo: keyof UserFormData, valor: string) => {
    setForm((prev) => ({ ...prev, [campo]: valor }));
    // Limpiar el error del campo cuando el usuario empieza a modificarlo
    if (errores[campo]) {
      setErrores((prev) => ({ ...prev, [campo]: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrores({});
    const schema = isEditing ? usuarioEditadoSchema : usuarioNuevoSchema;
    const validacion = schema.safeParse({ ...form, contrasena: form.contrasena ?? '' });
    if (!validacion.success) {
      const errs: Errors = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0] as keyof UserFormData;
        if (campo && !errs[campo]) errs[campo] = issue.message;
      }
      setErrores(errs);
      return;
    }

    setGuardando(true);
    setErrorServidor('');
    try {
      const datosAEnviar: UserFormData = { ...form, ...validacion.data };
      // En edición, si no se ingresó una nueva contraseña, no la enviamos
      if (isEditing && !form.contrasena) {
        delete datosAEnviar.contrasena;
      }
      await onGuardar(datosAEnviar);
    } catch (error) {
      setErrorServidor(error instanceof Error ? error.message : 'No se pudo guardar el usuario');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form className="usuario-formulario" onSubmit={handleSubmit} noValidate>
      <h2>{isEditing ? "Editar Usuario" : "Nuevo Usuario"}</h2>
      {errorServidor && <p role="alert">{errorServidor}</p>}

      <div className="form-group">
        <label htmlFor="nombreUsuario">
          Nombre de usuario <span className="required">*</span>
        </label>
        <input
          id="nombreUsuario"
          type="text"
          value={form.nombreUsuario}
          onChange={(e) => handleChange("nombreUsuario", e.target.value)}
          disabled={guardando}
          placeholder="Ej: juanperez"
        />
        {errores.nombreUsuario && (
          <span className="campo-error">{errores.nombreUsuario}</span>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="nickname">
          Nickname <span className="required">*</span>
        </label>
        <input
          id="nickname"
          type="text"
          value={form.nickname}
          onChange={(e) => handleChange("nickname", e.target.value)}
          disabled={guardando}
          placeholder="Ej: ElDestructor99"
        />
        {errores.nickname && (
          <span className="campo-error">{errores.nickname}</span>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="contrasena">
          Contraseña {!isEditing && <span className="required">*</span>}
          {isEditing && (
            <small className="hint">
              {" "}
              (Dejar vacío para mantener la actual)
            </small>
          )}
        </label>
        <input
          id="contrasena"
          type="password"
          value={form.contrasena || ""}
          onChange={(e) => handleChange("contrasena", e.target.value)}
          disabled={guardando}
          placeholder={isEditing ? "••••••••" : "Ingrese una contraseña"}
        />
        {errores.contrasena && (
          <span className="campo-error">{errores.contrasena}</span>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="imagen">Imagen (URL)</label>
        <input
          id="imagen"
          type="text"
          value={form.imagen}
          onChange={(e) => handleChange("imagen", e.target.value)}
          disabled={guardando}
          placeholder="https://ejemplo.com/avatar.jpg"
        />
        {errores.imagen && <span className="campo-error">{errores.imagen}</span>}
      </div>

      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={guardando}>
          {guardando ? "Guardando..." : isEditing ? "Actualizar" : "Guardar"}
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={onCancelar}
          disabled={guardando}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}


