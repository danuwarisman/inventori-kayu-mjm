import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';

@Injectable()
export class SupplierService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(keyword?: string) {
      const q = (keyword ?? '').trim();
      if (!q) {
        return this.prisma.supplier.findMany({
          orderBy: { idSupplier: 'asc' },
        });
      }

      const where = {
        OR: [
          { namaSupplier: { contains: q, mode: 'insensitive' as const } },
          { alamatSupplier: { contains: q, mode: 'insensitive' as const } },
          { kontakSupplier: { contains: q, mode: 'insensitive' as const } },
          ...(/^\d+$/.test(q) ? [{ idSupplier: Number(q) }] : []),
        ],
      };

      return this.prisma.supplier.findMany({
        where,
        orderBy: { idSupplier: 'asc' },
      });
    }

  async findOne(id: number) {
    return this.prisma.supplier.findUnique({
      where: { idSupplier: id },
    });
  }

  async create(data: CreateSupplierDto) {
    return this.prisma.supplier.create({ data });
  }

  async update(id: number, data: UpdateSupplierDto) {
    return this.prisma.supplier.update({
      where: { idSupplier: id },
      data,
    });
  }

  async remove(id: number) {
    return this.prisma.supplier.delete({
      where: { idSupplier: id },
    });
  }
}
