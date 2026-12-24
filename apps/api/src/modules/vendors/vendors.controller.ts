import { type Vendor } from '@echargex/shared';
import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { ApiErrorBodyDto } from '../../common/dto/api-error.dto';
import { VendorDto } from './dto/vendor.dto';
import { VendorsService } from './vendors.service';

@ApiTags('Vendors')
@Public()
@Controller('vendors')
export class VendorsController {
  constructor(private readonly vendors: VendorsService) {}

  @Get()
  @ApiOperation({ summary: 'List approved charging-point operators' })
  @ApiOkResponse({ type: [VendorDto] })
  list(): Promise<Vendor[]> {
    return this.vendors.listPublic();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an approved vendor' })
  @ApiOkResponse({ type: VendorDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<Vendor> {
    return this.vendors.getPublic(id);
  }
}
