import { useState } from 'react';
import { useUser } from '../context/UserContext';
import { UserList } from '../components/usuarios/UserList';
import { UserDetail } from '../components/usuarios/UserDetail';
import { UserForm, type UserFormData } from '../components/usuarios/UserForm';
import { Modal, NoticeModal } from '../components/ui';
import type { Usuario } from '../interfaces';
import { api } from '../services/api';
import { useCarga } from '../hooks/useCarga';
import { enfocarAlMontar } from '../hooks/enfocarAlMontar';
import './UsersPage.css';

// El listado se pide al entrar a esta pantalla, no se mantiene en memoria global.
const cargarUsuarios = () => api<Usuario[]>('/usuarios');

export function UsersPage() {
  const { usuarioLogueado, esAnfitrion, refrescarSesion, logout } = useUser();
  const { datos, cargando, error: errorCarga, recargar } = useCarga(cargarUsuarios);
  const usuarios = datos ?? [];
  const [selected, setSelected] = useState<Usuario>();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [idAEliminar, setIdAEliminar] = useState<number | null>(null);

  const own = selected?.idUsuario === usuarioLogueado?.idUsuario;
  const save = async (data: UserFormData) => {
    try {
      setError('');
      setBusy(true);
      const { idUsuario: _id, ...payload } = data;
      await api(
        selected ? `/usuarios/${selected.idUsuario}` : '/usuarios',
        selected ? 'PUT' : 'POST',
        payload,
      );
      if (selected && payload.contrasena) {
        // Cambiar la contraseña invalida el token: se cierra la sesión.
        await logout();
      } else {
        if (selected) await refrescarSesion();
        recargar();
      }
      setEditing(false);
      setSelected(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: number) => {
    setBusy(true);
    setError('');
    try {
      await api(`/usuarios/${id}`, 'DELETE');
      await logout();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo eliminar');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="users-page">
      <h1>Gestión de Usuarios</h1>
      {error && <p role="alert">{error}</p>}
      <NoticeModal
        isOpen={Boolean(error)}
        titulo="Aviso de Usuarios"
        mensaje={error}
        onClose={() => setError('')}
      />
      <Modal
        isOpen={idAEliminar !== null}
        title="Eliminar cuenta"
        message="¿Eliminar tu cuenta? Si tiene personajes o partidas, primero deberás resolver esas relaciones."
        confirmText="Eliminar cuenta"
        onConfirm={() => {
          const id = idAEliminar;
          setIdAEliminar(null);
          if (id !== null) void remove(id);
        }}
        onCancel={() => setIdAEliminar(null)}
      />
      {errorCarga && (
        <p role="alert">
          {errorCarga}{' '}
          <button type="button" className="btn-secondary" onClick={recargar}>
            Reintentar
          </button>
        </p>
      )}
      {usuarioLogueado && esAnfitrion && !editing && (
        <button
          className="btn-primary"
          onClick={() => {
            setSelected(undefined);
            setEditing(true);
          }}
        >
          Nuevo usuario
        </button>
      )}
      {editing ? (
        <UserForm usuario={selected} onGuardar={save} onCancelar={() => setEditing(false)} />
      ) : (
        <>
          <UserList
            usuarios={usuarios}
            onSeleccionar={setSelected}
            cargando={busy || cargando}
            usuarioSeleccionadoId={selected?.idUsuario}
          />
          {selected && (
            <div
              className="usuario-modal-overlay"
              onClick={() => setSelected(undefined)}
              role="dialog"
              aria-modal="true"
              tabIndex={-1}
              ref={enfocarAlMontar}
              onKeyDown={(e) => {
                // Con la confirmación abierta, Escape la cierra a ella (lo maneja Modal).
                if (e.key === 'Escape' && idAEliminar === null) setSelected(undefined);
              }}
            >
              <div className="usuario-modal-content" onClick={(e) => e.stopPropagation()}>
                <UserDetail
                  usuario={selected}
                  onCerrar={() => setSelected(undefined)}
                  onEditar={own ? () => setEditing(true) : undefined}
                  onEliminar={own ? setIdAEliminar : undefined}
                />
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
