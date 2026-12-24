import { type IssueReport, type Paginated, type Review } from '@echargex/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { type AuthUser } from '../../common/auth/principal';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { ApiErrorBodyDto } from '../../common/dto/api-error.dto';
import { PageQueryDto } from '../../common/dto/pagination.dto';
import { CreateIssueDto, CreateReviewDto, IssueReportDto, PaginatedReviewDto, ReviewDto } from './dto/feedback.dto';
import { FeedbackService } from './feedback.service';

@ApiTags('Stations')
@Controller('stations/:id')
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Public()
  @Get('reviews')
  @ApiOperation({ summary: 'Reviews of a station (newest first)' })
  @ApiOkResponse({ type: PaginatedReviewDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  reviews(@Param('id', ParseUUIDPipe) id: string, @Query() q: PageQueryDto): Promise<Paginated<Review>> {
    return this.feedback.listStationReviews(id, q.page ?? 1, q.pageSize ?? 20);
  }

  @Post('reviews')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create or update my review of a station (one per user per station)' })
  @ApiCreatedResponse({ type: ReviewDto })
  @ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
  @ApiForbiddenResponse({ type: ApiErrorBodyDto, description: 'Vendors cannot review their own stations' })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  review(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateReviewDto,
  ): Promise<Review> {
    return this.feedback.upsertReview(user, id, body);
  }

  @Post('issues')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Report a problem with a station or connector' })
  @ApiCreatedResponse({ type: IssueReportDto })
  @ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  issue(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateIssueDto,
  ): Promise<IssueReport> {
    return this.feedback.reportIssue(user, id, body);
  }
}
