import { type Type as ClassType } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class PageQueryDto {
  @ApiPropertyOptional({ description: '1-based page number', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;

  @ApiPropertyOptional({ description: 'Items per page', default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export interface PageResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

export const toPage = <T>(items: T[], page: number, pageSize: number, total: number): PageResult<T> => ({
  items,
  page,
  pageSize,
  total,
  hasMore: page * pageSize < total,
});

/** Builds a concrete Swagger schema class for `Paginated<Item>` (generic classes can't be described). */
export function PaginatedDto<T>(item: ClassType<T>) {
  class PaginatedResult {
    @ApiProperty({ type: [item] })
    items!: T[];

    @ApiProperty({ example: 1 })
    page!: number;

    @ApiProperty({ example: 20 })
    pageSize!: number;

    @ApiProperty({ example: 137 })
    total!: number;

    @ApiProperty({ example: true })
    hasMore!: boolean;
  }
  Object.defineProperty(PaginatedResult, 'name', { value: `Paginated${item.name.replace(/Dto$/, '')}` });
  return PaginatedResult;
}
