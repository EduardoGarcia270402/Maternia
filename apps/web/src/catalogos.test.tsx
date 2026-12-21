import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CatalogosProvider, etiquetaDe, opcionesDe, useCatalogos } from './catalogos';

const cat = { MOTIVO_CONSULTA: [{ codigo: 'CONTROL', etiqueta: 'Control prenatal' }] };
function Lector() { const { catalogos } = useCatalogos(); return <p>{opcionesDe(catalogos, 'MOTIVO_CONSULTA').map(o => o.texto).join(',') || 'vacío'}</p>; }

describe('catálogos', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(cat), { status: 200, headers: { 'Content-Type': 'application/json' } }))));
  afterEach(() => vi.unstubAllGlobals());
  it('carga las listas una vez y las comparte con los formularios', async () => {
    render(<CatalogosProvider><Lector /></CatalogosProvider>);
    expect(await screen.findByText('Control prenatal')).toBeInTheDocument();
  });
  it('etiquetaDe y opcionesDe tolerar listas ausentes', () => {
    expect(etiquetaDe(cat, 'MOTIVO_CONSULTA', 'CONTROL')).toBe('Control prenatal');
    expect(etiquetaDe(cat, 'MOTIVO_CONSULTA', 'OTRO')).toBe('OTRO');
    expect(etiquetaDe(cat, 'NO_EXISTE', null)).toBe('—');
    expect(opcionesDe(cat, 'NO_EXISTE')).toEqual([]);
  });
});
