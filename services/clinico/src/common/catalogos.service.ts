import { BadRequestException, ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

type Tipo = 'ANTECEDENTE_PERSONAL' | 'ANTECEDENTE_FAMILIAR' | 'METODO_PLANIFICACION' | 'MOTIVO_CONSULTA' | 'CIERRE_EMBARAZO' | 'CIERRE_PLANIFICACION';
const par = (codigo: string, etiqueta: string) => ({ codigo, etiqueta });

/** Lista inicial de trabajo: la obstetra la valida y la amplía desde la aplicación (sección 11 del documento de requisitos). */
export const CATALOGOS_INICIALES: Record<Tipo, { codigo: string; etiqueta: string }[]> = {
  ANTECEDENTE_PERSONAL: [par('HTA', 'Hipertensión arterial'), par('DIABETES', 'Diabetes'), par('CARDIOPATIA', 'Cardiopatía'), par('ASMA', 'Asma'), par('PREECLAMPSIA', 'Preeclampsia en un embarazo anterior'), par('CIRUGIA_PELVICA', 'Cirugía pélvica previa'), par('ITS', 'Infección de transmisión sexual')],
  ANTECEDENTE_FAMILIAR: [par('HTA', 'Hipertensión arterial'), par('DIABETES', 'Diabetes'), par('CARDIOPATIA', 'Cardiopatía'), par('GEMELAR', 'Embarazos gemelares'), par('CANCER', 'Cáncer de mama o de ovario')],
  METODO_PLANIFICACION: [par('INYECTABLE_MENSUAL', 'Inyectable mensual'), par('INYECTABLE_TRIMESTRAL', 'Inyectable trimestral'), par('IMPLANTE', 'Implante subdérmico'), par('DIU', 'Dispositivo intrauterino'), par('PILDORA', 'Píldora anticonceptiva')],
  MOTIVO_CONSULTA: [par('CONTROL_PRENATAL', 'Control prenatal'), par('CONTROL_PLANIFICACION', 'Control de planificación familiar'), par('MOLESTIA', 'Consulta por molestia'), par('RESULTADOS', 'Revisión de resultados'), par('OTRO', 'Otro motivo')],
  CIERRE_EMBARAZO: [par('PARTO', 'Parto vaginal'), par('CESAREA', 'Cesárea'), par('ABORTO', 'Aborto'), par('TRASLADO', 'Traslado a otro centro')],
  CIERRE_PLANIFICACION: [par('CAMBIO_METODO', 'Cambio de método'), par('EMBARAZO', 'Embarazo'), par('DESEO_EMBARAZO', 'Desea un embarazo'), par('ABANDONO', 'Abandono del seguimiento')]
};

@Injectable()
export class CatalogosService implements OnModuleInit {
  constructor(private prisma: PrismaService) {}
  async onModuleInit() {
    for (const [tipo, items] of Object.entries(CATALOGOS_INICIALES))
      for (const i of items)
        await this.prisma.catalogo.upsert({ where: { tipo_codigo: { tipo: tipo as Tipo, codigo: i.codigo } }, update: {}, create: { tipo: tipo as Tipo, ...i } });
  }
  async todos() {
    const filas = await this.prisma.catalogo.findMany({ where: { activo: true }, orderBy: { etiqueta: 'asc' } });
    const salida: Record<string, { codigo: string; etiqueta: string }[]> = {};
    for (const f of filas) (salida[f.tipo] ??= []).push({ codigo: f.codigo, etiqueta: f.etiqueta });
    return salida;
  }
  /** Lanza 400 si algún código no pertenece al catálogo activo. */
  async validar(tipo: Tipo, codigos: string[], nombre: string) {
    if (!codigos.length) return;
    const validos = await this.prisma.catalogo.findMany({ where: { tipo, activo: true, codigo: { in: codigos } } });
    if (validos.length !== new Set(codigos).size) throw new BadRequestException(`Hay valores de «${nombre}» que no existen en la lista`);
  }
  async etiqueta(tipo: Tipo, codigo: string): Promise<string | null> {
    return (await this.prisma.catalogo.findUnique({ where: { tipo_codigo: { tipo, codigo } } }))?.etiqueta ?? null;
  }
  async agregar(tipo: Tipo, etiqueta: string) {
    const codigo = etiqueta.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
    if (!codigo) throw new BadRequestException('Escribe un nombre válido');
    if (await this.prisma.catalogo.findUnique({ where: { tipo_codigo: { tipo, codigo } } })) throw new ConflictException('Ese elemento ya existe en la lista');
    return this.prisma.catalogo.create({ data: { tipo, codigo, etiqueta } });
  }
}
