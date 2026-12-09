import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { SeatMapController } from "./seat-map.controller";
import { SeatMapTemplatesController } from "./templates/seat-map-templates.controller";
import { SeatMapTemplatesService } from "./templates/seat-map-templates.service";
import { SeatMapGateway } from "./seat-map.gateway";
import { SeatMapService } from "./seat-map.service";
import { SeatSnapshotJob } from "./seat-snapshot.job";

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [SeatMapController, SeatMapTemplatesController],
  providers: [SeatMapService, SeatMapGateway, SeatSnapshotJob, SeatMapTemplatesService],
  exports: [SeatMapGateway],
})
export class SeatMapModule {}
