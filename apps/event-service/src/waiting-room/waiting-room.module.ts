import { Global, Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { InternalWaitingRoomController } from "./internal-waiting-room.controller";
import { WaitingRoomController } from "./waiting-room.controller";
import { WaitingRoomService } from "./waiting-room.service";

// Global — WaitingRoomService is used from EventsController and
// InternalEventsController, in different feature modules; simplest to make it
// available everywhere like this service's other cross-cutting infra
// (PrismaModule, RedisModule) rather than importing WaitingRoomModule into
// every module that needs it.
@Global()
@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [WaitingRoomController, InternalWaitingRoomController],
  providers: [WaitingRoomService],
  exports: [WaitingRoomService],
})
export class WaitingRoomModule {}
