import { MVS_LEGAL_OFFICER, MVS_OFFICER, MVS_SUPERVISOR } from './shared/constants';

export const VERSION = '1.0';
export const MVS_ADMIN_PAGE = {
    RETRIEVE: 'retrieve',
    REASSIGN: 'reassign'
} as const;

export const fetchDocument = {
    version: "v1",
    id: "mosip.registration.packet.reader",
    source: "REGISTRATION_CLIENT",
    process: "MVS_DOC"
}
export const IDS = {
    login: 'mosip.mvs.user.login',
    applicationList: 'mosip.mvs.user.application.list',
    scheduleInterview: 'mosip.mvs.user.schedule.interview'

};
export const APPEND_URL = {
    auth: '/auth/login',
    application_list: '/applications/user/',
    applications: '/applications/',
    status: '/status',
    search: 'search',
    schedule_interview: '/schedule/interview',
    upload_document: '/upload/documents',
    fetch_documents:'fetch/document',
    get_config: 'get-config',
    save_modified: '/modify_demographics',
    reassign_officer: 'reassign-officer'
}

export const MVS_OFFICER_ROLE_OPTIONS = [
    { value: MVS_OFFICER, label: 'MVS Officer' },
    { value: MVS_SUPERVISOR, label: 'MVS Supervisor' },
    { value: MVS_LEGAL_OFFICER, label: 'MVS Legal Officer' }
] as const;