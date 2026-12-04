import { describe, expect, it, vi } from 'vitest';
import type { EntityManager } from '@mikro-orm/core';
import { UsuarioRepository } from '../repositories/user.repository';
import { Usuario } from '../entities/User.entity';
import { Anfitrion } from '../entities/Host.entity';
import { Jugador } from '../entities/Player.entity';

describe('UsuarioRepository.findAll — orden por prioridad de rol y luego por ID', () => {
  it('ordena Anfitriones primero, luego Jugadores, luego Usuarios y desempata por idUsuario ascendente', async () => {
    const usuariosMock = [
      { idUsuario: 5, nickname: 'anf_5' },
      { idUsuario: 1, nickname: 'usu_1' },
      { idUsuario: 4, nickname: 'jug_4' },
      { idUsuario: 2, nickname: 'anf_2' },
      { idUsuario: 3, nickname: 'usu_3' },
      { idUsuario: 6, nickname: 'jug_6' },
    ] as Usuario[];

    const findMock = vi.fn().mockImplementation(async (entity: unknown) => {
      if (entity === Usuario) return usuariosMock;
      if (entity === Anfitrion)
        return [{ usuario: { idUsuario: 5 } }, { usuario: { idUsuario: 2 } }];
      if (entity === Jugador)
        return [
          { usuario: { idUsuario: 6 } },
          { usuario: { idUsuario: 4 } },
          { usuario: { idUsuario: 2 } },
        ];
      return [];
    });

    const repo = new UsuarioRepository({ find: findMock } as unknown as EntityManager);
    const resultado = await repo.findAll();

    // Anfitriones (2, 5) -> Jugadores (4, 6) -> Usuarios (1, 3)
    expect(resultado.map((usuario) => usuario.idUsuario)).toEqual([2, 5, 4, 6, 1, 3]);
  });
});
