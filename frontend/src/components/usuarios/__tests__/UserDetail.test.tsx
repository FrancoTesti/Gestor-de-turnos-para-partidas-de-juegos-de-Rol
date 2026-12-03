import { render, screen } from "@testing-library/react";
import { UserDetail } from "../UserDetail";

const usuarioMock = {
  idUsuario: 1,
  nombreUsuario: "Test User",
  imagen: "",
  nickname: "tester",
};

describe("UserDetail", () => {
  it("mantiene el orden de hooks al cambiar de detalle a estado de carga", () => {
    const { rerender } = render(<UserDetail usuario={usuarioMock} />);

    rerender(<UserDetail usuario={usuarioMock} cargando />);

    expect(
      screen.getByText("Cargando información del usuario..."),
    ).toBeInTheDocument();
  });
});
