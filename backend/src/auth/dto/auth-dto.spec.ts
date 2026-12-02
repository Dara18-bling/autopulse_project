import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from './login.dto';
import { RegisterDto } from './register.dto';

describe('authentication DTO validation', () => {
  it('trims and lowercases email before login validation', async () => {
    const dto = plainToInstance(LoginDto, {
      email: '  Driver.One@Example.com  ',
      password: 'Password123!',
    });

    expect(dto.email).toBe('driver.one@example.com');
    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('trims and lowercases email before registration validation', async () => {
    const dto = plainToInstance(RegisterDto, {
      fullName: 'Customer Name',
      email: '  Customer@Example.com  ',
      password: 'Password123!',
    });

    expect(dto.email).toBe('customer@example.com');
    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects malformed email addresses after normalization', async () => {
    const dto = plainToInstance(LoginDto, {
      email: ' not-an-email ',
      password: 'Password123!',
    });

    const errors = await validate(dto);
    expect(errors.some((error) => error.property === 'email')).toBe(true);
  });
});
