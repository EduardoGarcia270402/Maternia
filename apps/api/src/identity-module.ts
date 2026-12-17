import {Module} from '@nestjs/common';
import {IdentityController} from './identity-routes';
import {Service} from './service';
import {MailVerification} from './mail-verification';
@Module({controllers:[IdentityController],providers:[Service,MailVerification]})
export class IdentityModule {}
