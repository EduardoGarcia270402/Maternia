import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Alerta, Avatar, Boton, Campo, Casilla, Confirmar, Dialogo, Etiqueta, GrupoCasillas, Pasos, Selector, Vacio } from './ui/componentes';
import { AvisosProvider, useAviso } from './ui/Avisos';

describe('Campo', () => {
  it('asocia la etiqueta, marca lo obligatorio y anuncia el error', () => {
    render(<Campo etiqueta="Cédula" error="La cédula no es válida" />);
    const campo = screen.getByLabelText(/Cédula/);
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo).toHaveAttribute('aria-required', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('La cédula no es válida');
    expect(campo).toHaveAccessibleDescription('La cédula no es válida');
  });
  it('indica los campos opcionales y muestra la ayuda', () => {
    render(<Campo etiqueta="Teléfono" opcional ayuda="Solo números" />);
    expect(screen.getByLabelText(/Teléfono/)).not.toHaveAttribute('aria-required');
    expect(screen.getByText('(opcional)')).toBeInTheDocument();
    expect(screen.getByLabelText(/Teléfono/)).toHaveAccessibleDescription('Solo números');
  });
});

describe('Selector, Casilla y GrupoCasillas', () => {
  it('permite elegir una opción de la lista', async () => {
    const cambio = vi.fn();
    render(<Selector etiqueta="Rol" opciones={[{ valor: 'O', texto: 'Obstetra' }]} onChange={e => cambio(e.target.value)} />);
    await userEvent.selectOptions(screen.getByLabelText(/Rol/), 'O');
    expect(cambio).toHaveBeenCalledWith('O');
  });
  it('la casilla se alterna desde su etiqueta', async () => {
    render(<Casilla etiqueta="Acepto" ayuda="Detalle" />);
    await userEvent.click(screen.getByText('Acepto'));
    expect(screen.getByLabelText(/Acepto/)).toBeChecked();
  });
  it('el grupo agrega y quita elementos de la selección', async () => {
    const cambiar = vi.fn();
    const { rerender } = render(<GrupoCasillas leyenda="Antecedentes" opciones={[{ codigo: 'HTA', etiqueta: 'Hipertensión' }, { codigo: 'ASMA', etiqueta: 'Asma' }]} seleccion={['ASMA']} cambiar={cambiar} ayuda="Marca los que apliquen" />);
    await userEvent.click(screen.getByLabelText('Hipertensión'));
    expect(cambiar).toHaveBeenLastCalledWith(['ASMA', 'HTA']);
    await userEvent.click(screen.getByLabelText('Asma'));
    expect(cambiar).toHaveBeenLastCalledWith([]);
    rerender(<GrupoCasillas leyenda="Antecedentes" opciones={[]} seleccion={[]} cambiar={cambiar} />);
    expect(screen.getByRole('group', { name: 'Antecedentes' })).toBeInTheDocument();
  });
});

describe('Boton, Etiqueta, Alerta, Vacio, Pasos, Avatar', () => {
  it('el botón en carga queda deshabilitado y lo anuncia', () => {
    render(<Boton cargando>Guardar</Boton>);
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true');
  });
  it('la alerta de peligro es un aviso asertivo', () => {
    render(<Alerta tono="peligro" titulo="Error">Algo falló</Alerta>);
    expect(screen.getByRole('alert')).toHaveTextContent('Algo falló');
  });
  it('muestra etiquetas y el estado vacío con su acción', () => {
    render(<><Etiqueta tono="ok">Activa</Etiqueta><Vacio titulo="Nada aún" texto="Explicación" accion={<button>Crear</button>} /></>);
    expect(screen.getByText('Activa')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear' })).toBeInTheDocument();
  });
  it('los pasos marcan el actual para lectores de pantalla', () => {
    render(<Pasos pasos={['Buscar', 'Consentimiento', 'Revisar']} actual={1} />);
    expect(screen.getByText('Consentimiento').closest('li')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText('Buscar').closest('li')).toHaveClass('hecho');
  });
  it('el avatar usa iniciales o la foto con texto alternativo', () => {
    const { rerender } = render(<Avatar nombre="Ana Mena" />);
    expect(screen.getByText('AM')).toBeInTheDocument();
    rerender(<Avatar nombre="Ana Mena" foto="data:image/png;base64,AAAA" />);
    expect(screen.getByAltText('Foto de Ana Mena')).toBeInTheDocument();
  });
});

describe('Dialogo y Confirmar', () => {
  it('se abre con título accesible y se cierra con el botón', async () => {
    const cerrar = vi.fn();
    render(<Dialogo abierto titulo="Corregir datos" cerrar={cerrar}><p>Contenido</p></Dialogo>);
    expect(screen.getByRole('dialog', { name: 'Corregir datos' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(cerrar).toHaveBeenCalled();
  });
  it('no renderiza nada cuando está cerrado', () => {
    render(<Dialogo abierto={false} titulo="X" cerrar={() => undefined}>y</Dialogo>);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('Confirmar pide confirmación explícita de acciones que no se deshacen', async () => {
    const ok = vi.fn(), cerrar = vi.fn();
    render(<Confirmar abierto titulo="Suspender cuenta" texto="Se cerrarán las sesiones" textoConfirmar="Suspender" peligro alConfirmar={ok} cerrar={cerrar} />);
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(cerrar).toHaveBeenCalled(); expect(ok).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Suspender' }));
    expect(ok).toHaveBeenCalled();
  });
});

describe('Avisos', () => {
  function Disparador() { const avisar = useAviso(); return <><button onClick={() => avisar('Guardado')}>ok</button><button onClick={() => avisar('Falló', 'error')}>mal</button></>; }
  it('anuncia los avisos y los errores permanecen hasta cerrarlos', async () => {
    render(<AvisosProvider><Disparador /></AvisosProvider>);
    await userEvent.click(screen.getByText('ok'));
    expect(screen.getByRole('status')).toHaveTextContent('Guardado');
    await userEvent.click(screen.getByText('mal'));
    expect(screen.getByRole('alert')).toHaveTextContent('Falló');
    await userEvent.click(screen.getAllByRole('button', { name: 'Cerrar aviso' })[1]);
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
  it('los avisos informativos desaparecen solos', async () => {
    vi.useFakeTimers();
    render(<AvisosProvider><Disparador /></AvisosProvider>);
    act(() => screen.getByText('ok').click());
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(6500); });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});
