import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/autopulse.enums';
import { CreateServiceTypeDto } from './dto/create-service-type.dto';
import { QueryServiceTypesDto } from './dto/query-service-types.dto';
import { UpdateServiceTypeDto } from './dto/update-service-type.dto';
import { ServiceTypesService } from './service-types.service';
import { SERVICE_IMAGE_MAX_BYTES } from './service-image-storage';

const serviceImageInterceptor = () => FileInterceptor('image', {
  limits: { fileSize: SERVICE_IMAGE_MAX_BYTES },
  fileFilter: (_request, file, callback) => {
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.mimetype.toLowerCase())) {
      callback(new BadRequestException('Choose a JPG, JPEG, PNG, or WebP image.'), false);
      return;
    }
    callback(null, true);
  },
});

@Controller('service-types')
export class ServiceTypesController {
  constructor(private readonly serviceTypesService: ServiceTypesService) {}

  @Public()
  @Get()
  findAll(@Query() query: QueryServiceTypesDto) {
    return this.serviceTypesService.findAll(query, false);
  }

  @Roles(UserRole.WORKSHOP_MANAGER)
  @Get('manage')
  findAllForManager(@Query() query: QueryServiceTypesDto) {
    return this.serviceTypesService.findAll(query, true);
  }

  @Public()
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.serviceTypesService.findOne(id);
  }

  @Roles(UserRole.WORKSHOP_MANAGER)
  @UseInterceptors(serviceImageInterceptor())
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateServiceTypeDto, @UploadedFile() file?: any) {
    return this.serviceTypesService.create(dto, file);
  }

  @Roles(UserRole.WORKSHOP_MANAGER)
  @UseInterceptors(serviceImageInterceptor())
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateServiceTypeDto,
    @UploadedFile() file?: any,
  ) {
    return this.serviceTypesService.update(id, dto, file);
  }

  @Roles(UserRole.WORKSHOP_MANAGER)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.serviceTypesService.remove(id);
  }
}
