import { BaseApi } from '../../shared/infrastructure/base-api.js';

const summariesPath = '/tour-summaries';

export class TourClosureApi extends BaseApi {
    getByGroup(expeditionGroupId) {
        return this.http.get(`${summariesPath}/group/${expeditionGroupId}`);
    }

    close(resource) {
        return this.http.post(summariesPath, resource);
    }
}
