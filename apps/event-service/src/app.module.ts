import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ActivityLogModule } from "./activity-log/activity-log.module";
import { ArtistsModule } from "./artists/artists.module";
import { OrganizersModule } from "./organizers/organizers.module";
import { CategoriesModule } from "./categories/categories.module";
import { EventsModule } from "./events/events.module";
import { HealthController } from "./health/health.controller";
import { HoldsModule } from "./holds/holds.module";
import { MetricsModule } from "./metrics/metrics.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RabbitMqModule } from "./rabbitmq/rabbitmq.module";
import { RedisModule } from "./redis/redis.module";
import { SeatMapModule } from "./seat-map/seat-map.module";
import { TicketTypesModule } from "./ticket-types/ticket-types.module";
import { ShowtimesModule } from "./showtimes/showtimes.module";
import { RecommendationsModule } from "./recommendations/recommendations.module";
import { MediaModule } from "./media/media.module";
import { MembershipsModule } from "./memberships/memberships.module";
import { PromotionsModule } from "./promotions/promotions.module";
import { CaptchaModule } from "./captcha/captcha.module";
import { WaitingRoomModule } from "./waiting-room/waiting-room.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    ActivityLogModule,
    RedisModule,
    RabbitMqModule,
    MetricsModule,
    WaitingRoomModule,
    CaptchaModule,
    CategoriesModule,
    ArtistsModule,
    OrganizersModule,
    EventsModule,
    TicketTypesModule,
    ShowtimesModule,
    RecommendationsModule,
    MediaModule,
    SeatMapModule,
    HoldsModule,
    MembershipsModule,
    PromotionsModule,
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
