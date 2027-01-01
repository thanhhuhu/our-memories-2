import { Body, Controller, Get, Patch, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { photoPath } from '../photos/photo-path.js';
import { MembersService } from './members.service.js';

const nameSchema = z.object({
  name: z
    .string()
    .trim()
    .max(50)
    .nullable()
    .transform((name) => name || null),
});
const avatarSchema = z.object({ path: photoPath.nullable() });

/** You can only change your own name and photo. */
@Controller('members')
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get()
  list() {
    return this.members.list();
  }

  @Patch('me')
  rename(
    @CurrentUser('id') userId: string,
    @Body({ schema: nameSchema }) { name }: z.infer<typeof nameSchema>,
  ) {
    return this.members.update(userId, { name });
  }

  /** Upload the picture with POST /photos first, then send its path (null removes it). */
  @Put('me/avatar')
  setAvatar(
    @CurrentUser('id') userId: string,
    @Body({ schema: avatarSchema }) { path }: z.infer<typeof avatarSchema>,
  ) {
    return this.members.update(userId, { avatarPath: path });
  }
}
