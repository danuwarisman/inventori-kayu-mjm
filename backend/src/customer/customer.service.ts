import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomerService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCustomerDto) {
    return this.prisma.customer.create({
      data: {
        ...dto,
        // String kosong berarti "tidak ada email" -> simpan NULL, bukan ''.
        emailCustomer: dto.emailCustomer?.trim() || null,
      },
    });
  }

  async findAll() {
    return this.prisma.customer.findMany({
      where: { deletedAt: null },
      orderBy: { idCustomer: 'desc' },
    });
  }

  async findOne(id: number) {
    const customer = await this.prisma.customer.findFirst({
      where: {
        idCustomer: id,
        deletedAt: null,
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer tidak ditemukan');
    }

    return customer;
  }

  async update(id: number, dto: UpdateCustomerDto) {
    await this.findOne(id);

    const { emailCustomer, ...rest } = dto;

    return this.prisma.customer.update({
      where: { idCustomer: id },
      data: {
        ...rest,
        // Hanya sentuh kolom email kalau field-nya memang dikirim (bisa dikosongkan -> NULL).
        ...(emailCustomer === undefined
          ? {}
          : { emailCustomer: emailCustomer.trim() || null }),
      },
    });
  }

  async remove(id: number) {
    await this.findOne(id);

    return this.prisma.customer.update({
      where: { idCustomer: id },
      data: { deletedAt: new Date() },
    });
  }
}
