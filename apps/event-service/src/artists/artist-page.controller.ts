import { Controller, Get, Param } from "@nestjs/common";
import { Actor, CurrentActor } from "../auth/current-actor.decorator";
import { ArtistPageService } from "./artist-page.service";

/** The artist page as seen by the viewer (public; signing in adds whether they hold a membership card). */
@Controller("artists/:id")
export class ArtistPageController {
  constructor(private readonly page: ArtistPageService) {}

  @Get("viewer")
  viewer(@Param("id") id: string, @CurrentActor() actor: Actor) {
    return this.page.viewerState(id, actor);
  }
}
