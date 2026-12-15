import { validate } from 'class-validator';
import { CreatePlankDto } from '../../src/sawmill/dto/create-plank.dto';
import { UpdatePlankDto } from '../../src/sawmill/dto/update-plank.dto';

const dims = { tinggi: 2, lebar: 100, panjang: 200, volumePlank: 0.4 };

function createDto(gradePapan?: string): CreatePlankDto {
  const dto = new CreatePlankDto();
  Object.assign(dto, dims, gradePapan === undefined ? {} : { gradePapan });
  return dto;
}

describe('WBT-SAW-005 whitelist grade plank', () => {
  it('menerima Grade A, Grade B, Grade C', async () => {
    for (const grade of ['Grade A', 'Grade B', 'Grade C']) {
      expect(await validate(createDto(grade))).toHaveLength(0);
    }
  });

  it('menolak grade di luar daftar seperti X', async () => {
    const errors = await validate(createDto('X'));
    expect(errors.map((e) => e.property)).toContain('gradePapan');
  });

  it('update menolak grade di luar daftar', async () => {
    const dto = new UpdatePlankDto();
    dto.gradePapan = 'X';
    expect((await validate(dto)).map((e) => e.property)).toContain('gradePapan');
  });

  it('grade boleh diisi Grade A bila dikosongkan (default service)', async () => {
    expect(await validate(createDto())).toHaveLength(0);
  });
});