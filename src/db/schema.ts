import { sql } from 'drizzle-orm';
import {
  boolean,
  customType,
  date,
  index,
  integer,
  json,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

export const empInfo = pgTable(
  "emp_info",
  {
    empNo: integer("emp_no"),
    empNam: varchar("emp_nam", { length: 100 }),
    empName0: varchar("emp_name0", { length: 50 }).notNull(),
    empName1: varchar("emp_name1", { length: 50 }).notNull(),
    empName2: varchar("emp_name2", { length: 50 }).notNull(),
    empName3: varchar("emp_name3", { length: 50 }).notNull(),
    empName4: varchar("emp_name4", { length: 50 }).notNull(),
    secNo: integer("sec_no"),
    birthPlace: varchar("birth_place", { length: 100 }).notNull(),
    birthDat: varchar("birth_dat", { length: 100 }),
    sex: integer("sex"),
    fsNo: varchar("fs_no", { length: 100 }),
    fsDat: varchar("fs_dat", { length: 100 }),
    fscNo: varchar("fsc_no", { length: 100 }),
    idNo: varchar("id_no", { length: 100 }),
    idDat: varchar("id_dat", { length: 100 }),
    idPlace: varchar("id_place", { length: 100 }),
    natNo: integer("nat_no"),
    naidNo: varchar("naid_no", { length: 100 }),
    naidDat: varchar("naid_dat", { length: 100 }),
    religion: varchar("religion", { length: 100 }),
    nationality: varchar("nationality", { length: 100 }),
    address: varchar("address", { length: 100 }),
    avNo: varchar("av_no", { length: 100 }),
    stNo: varchar("st_no", { length: 100 }),
    housNo: varchar("hous_no", { length: 100 }),
    extendedService: integer("extended_service"),
    mobile: varchar("mobile", { length: 100 }),
    cardNo: varchar("card_no", { length: 100 }),
    marStatus: varchar("mar_status", { length: 100 }),
    marMot: integer("mar_mot"),
    spouseNam: varchar("spouse_nam", { length: 100 }),
    spouseNat: varchar("spouse_nat", { length: 100 }),
    childNo: varchar("child_no", { length: 100 }),
    mother: varchar("mother", { length: 100 }),
    bloodType: varchar("blood_type", { length: 100 }),
    empId: varchar("emp_id", { length: 100 }),
    empidDat: varchar("empid_dat", { length: 100 }),
    fileNo: varchar("file_no", { length: 100 }),
    empDat: timestamp("emp_dat", { withTimezone: false }),
    reEmpDat: varchar("re_emp_dat", { length: 100 }),
    empType: integer("emp_type"),
    empTeacher: varchar("emp_teacher", { length: 100 }),
    positionNo: varchar("position_no", { length: 100 }),
    degree: varchar("degree", { length: 100 }),
    levl: varchar("levl", { length: 100 }),
    salary: varchar("salary", { length: 100 }),
    paycenterNo: integer("paycenter_no"),
    stopSalary: integer("stop_salary"),
    retired: integer("retired"),
    jobIndep: varchar("job_indep", { length: 200 }),
    noRetair: varchar("no_retair", { length: 100 }),
    empOrderNo: varchar("emp_order_no", { length: 100 }),
    vacCredit: varchar("vac_credit", { length: 100 }),
    isEmpTransfer: integer("is_emp_transfer"),
    isEmpTecknical: varchar("is_emp_tecknical", { length: 100 }),
    political: integer("political"),
    vacCreditTo: varchar("vac_credit_to", { length: 100 }),
    sickCreditTo: varchar("sick_credit_to", { length: 100 }),
    vacCreditTo1: timestamp("vac_credit_to1", { withTimezone: false }),
    vacCredit1: varchar("vac_credit1", { length: 100 }),
    sickCredit1: varchar("sick_credit1", { length: 100 }),
    sickCreditTo1: varchar("sick_credit_to1", { length: 100 }),
    sickCredit: varchar("sick_credit", { length: 100 }),
    orderNo: varchar("order_no", { length: 100 }),
    posDat: varchar("pos_dat", { length: 100 }),
    chB: varchar("ch_b", { length: 100 }),
    sex1: varchar("sex1", { length: 100 }),
    mainIndex: varchar("main_index", { length: 100 }),
    email: varchar("email", { length: 100 }),
    extendedTime: varchar("extended_time", { length: 100 }),
    extendedDatefrom: varchar("extended_datefrom", { length: 100 }),
    extendedDateend: varchar("extended_dateend", { length: 100 }),
    extendedNote: varchar("extended_note", { length: 100 }),
    extendedBookNo: varchar("extended_book_no", { length: 100 }),
    extendedBookDate: varchar("extended_book_date", { length: 100 }),
    tel1: varchar("tel1", { length: 100 }),
    username: varchar("username", { length: 50 }),
    insetby: varchar("insetby", { length: 50 }),
    id: serial("id").primaryKey(),
    Email: text("Email"),
    photo: text("photo"),
  }
);

export const assets = pgTable(
  "assets",
  {
    id: serial("id").primaryKey(),
    assetname: varchar("assetname", { length: 200 }).notNull(),
    assetid: varchar("assetid", { length: 200 }).notNull(),
    purchasedate: date("purchasedate").notNull(),
    purchasefrom: varchar("purchasefrom", { length: 200 }).notNull(),
    manufacturer: varchar("manufacturer", { length: 200 }).notNull(),
    model: varchar("model", { length: 200 }).notNull(),
    status: integer("status").notNull(),
    supplier: varchar("supplier", { length: 255 }).notNull(),
    assetcondition: varchar("assetcondition", { length: 255 }).notNull(),
    warranty: varchar("warranty", { length: 255 }).notNull(),
    price: integer("price").notNull(),
    assetuser: varchar("assetuser", { length: 255 }).notNull(),
    description: varchar("description", { length: 255 }).notNull(),
    datetime: timestamp("datetime", { withTimezone: false }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("assetid").on(table.assetid),
  ],
);

export const attendance = pgTable(
  "attendance",
  {
    id: serial("id").primaryKey(),
    empno: integer("empno"),
    empname: varchar("empname"),
    month: varchar("month"),
    year: varchar("year"),
    attend: integer("attend").array(),
  }
);

export const author = pgTable(
  "author",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 50 }),
    bio: text("bio"),
  }
);

export const bookauth = pgTable(
  "bookauth",
  {
    id: serial("id").primaryKey(),
    name: text("name"),
    authid: integer("authid").notNull(),
  },
  (table) => [
    uniqueIndex("bookauth_authid_uindex").on(table.authid),
    uniqueIndex("bookauth_id_uindex").on(table.id),
  ],
);

export const books = pgTable(
  "books",
  {
    name: varchar("name", { length: 200 }).notNull(),
    subject: varchar("subject", { length: 200 }).notNull(),
    author: varchar("author", { length: 50 }).notNull(),
    classification: varchar("classification", { length: 50 }),
    authdate: varchar("authdate", { length: 50 }),
    indate: varchar("indate", { length: 50 }),
    id: serial("id").primaryKey(),
    authorid: integer("authorid"),
  }
);

export const certification = pgTable(
  "certification",
  {
    idCer: integer("id_cer"),
    empNo: integer("emp_no"),
    sciQua: text("sci_qua"),
    country: text("country"),
    cerDat: text("cer_dat"),
    inst: text("inst"),
    specialization: text("specialization"),
    equNo: text("equ_no"),
    equDat: text("equ_dat"),
    usedCer: text("used_cer"),
    depositionNo: text("deposition_no"),
    depositionDat: text("deposition_dat"),
    advocationNo: text("advocation_no"),
    advocationDat: text("advocation_dat"),
    advValidBokNo: text("adv_valid_bok_no"),
    advValidBokDat: text("adv_valid_bok_dat"),
    validBokNo: text("valid_bok_no"),
    validBokDat: text("valid_bok_dat"),
    university: text("university"),
    college: text("college"),
    department: text("department"),
    certificPublic: text("certific_public"),
    certPageIndex: text("cert_page_index"),
    certify: text("certify"),
    country1: text("country1"),
    staeStu: text("stae_stu"),
    unvOrderNo: text("unv_order_no"),
    unvOorderDate: text("unv_oorder_date"),
    studyType: text("study_type"),
    certifyType: text("certify_type"),
  }
);

export const clients = pgTable(
  "clients",
  {
    id: serial("id").primaryKey(),
    firstname: varchar("firstname", { length: 255 }).notNull(),
    lastname: varchar("lastname", { length: 255 }).notNull(),
    username: varchar("username", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    password: varchar("password", { length: 225 }).notNull(),
    clientid: varchar("clientid", { length: 225 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
    company: varchar("company", { length: 255 }).notNull(),
    address: varchar("address", { length: 255 }).notNull(),
    status: integer("status").notNull(),
    picture: varchar("picture", { length: 225 }).notNull(),
    date: timestamp("date", { withTimezone: false }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("clientid").on(table.clientid),
  ],
);

export const courses = pgTable(
  "courses",
  {
    id: serial("id").primaryKey(),
    code: varchar("code", { length: 50 }),
    name: text("name"),
    class: integer("class"),
    startdate: date("startdate"),
    enddate: date("enddate"),
    syllabus: text("syllabus"),
    material: text("material"),
    notes: text("notes"),
  }
);

export const departments = pgTable(
  "departments",
  {
    department: varchar("department", { length: 200 }).notNull(),
    departmentId: integer("department_id").notNull(),
    date: timestamp("date", { withTimezone: false }).defaultNow().notNull(),
    id: serial("id").primaryKey(),
    manager: varchar("manager", { length: 50 }),
    comanager: varchar("comanager", { length: 50 }),
  },
  (table) => [
    uniqueIndex("department").on(table.department),
  ],
);

export const designations = pgTable(
  "designations",
  {
    id: serial("id").primaryKey(),
    designation: varchar("designation", { length: 100 }).notNull(),
    department: varchar("department", { length: 100 }).notNull(),
    date: timestamp("date", { withTimezone: false }).defaultNow().notNull(),
  }
);

export const drivedocs = pgTable(
  "drivedocs",
  {
    id: serial("id").primaryKey(),
    fromName: varchar("from_name", { length: 50 }).notNull(),
    fromId: varchar("from_id", { length: 50 }).notNull(),
    toId: varchar("to_id", { length: 50 }).notNull(),
    fileName: varchar("file_name", { length: 100 }).notNull(),
    attachments: varchar("attachments", { length: 250 }).notNull(),
    thumbnaillink: varchar("thumbnaillink", { length: 250 }).notNull(),
    date: timestamp("date", { withTimezone: false }).defaultNow().notNull(),
  }
);

export const empdata = pgTable(
  "empdata",
  {
    empNo: integer("emp_no").unique(),
    empNam: varchar("emp_nam", { length: 63 }),
    secNo: integer("sec_no"),
    birthPlace: varchar("birth_place", { length: 35 }),
    birthDat: date("birth_dat"),
    sex: integer("sex"),
    fsNo: varchar("fs_no", { length: 12 }),
    fsDat: date("fs_dat"),
    fscNo: varchar("fsc_no", { length: 15 }),
    idNo: varchar("id_no", { length: 11 }),
    idDat: date("id_dat"),
    idPlace: varchar("id_place", { length: 33 }),
    natNo: integer("nat_no"),
    naidNo: varchar("naid_no", { length: 14 }),
    naidDat: date("naid_dat"),
    religion: varchar("religion", { length: 8 }),
    nationality: varchar("nationality", { length: 8 }),
    address: varchar("address", { length: 42 }),
    avNo: varchar("av_no", { length: 9 }),
    stNo: varchar("st_no", { length: 8 }),
    housNo: varchar("hous_no", { length: 9 }),
    extendedService: integer("extended_service"),
    mobile: varchar("mobile", { length: 17 }),
    cardNo: varchar("card_no", { length: 11 }),
    marStatus: varchar("mar_status", { length: 8 }),
    marMot: integer("mar_mot"),
    spouseNam: varchar("spouse_nam", { length: 42 }),
    spouseNat: integer("spouse_nat"),
    childNo: integer("child_no"),
    mother: varchar("mother", { length: 54 }),
    bloodType: varchar("blood_type", { length: 9 }),
    empId: integer("emp_id"),
    empidDat: date("empid_dat"),
    fileNo: integer("file_no"),
    empDat: date("emp_dat"),
    reEmpDat: date("re_emp_dat"),
    empType: integer("emp_type"),
    empTeacher: integer("emp_teacher"),
    positionNo: varchar("position_no", { length: 6 }),
    degree: varchar("degree", { length: 11 }),
    levl: varchar("levl", { length: 11 }),
    salary: varchar("salary", { length: 18 }),
    paycenterNo: integer("paycenter_no"),
    stopSalary: integer("stop_salary"),
    retired: integer("retired"),
    jobIndep: varchar("job_indep", { length: 140 }),
    noRetair: varchar("no_retair", { length: 6 }),
    empOrderNo: varchar("emp_order_no", { length: 18 }),
    vacCredit: integer("vac_credit"),
    isEmpTransfer: integer("is_emp_transfer"),
    isEmpTecknical: varchar("is_emp_tecknical", { length: 9 }),
    political: integer("political"),
    vacCreditTo: date("vac_credit_to"),
    sickCreditTo: date("sick_credit_to"),
    vacCreditTo1: date("vac_credit_to1"),
    vacCredit1: integer("vac_credit1"),
    sickCredit1: integer("sick_credit1"),
    sickCreditTo1: date("sick_credit_to1"),
    sickCredit: integer("sick_credit"),
    orderNo: varchar("order_no", { length: 12 }),
    posDat: date("pos_dat"),
    chB: varchar("ch_b", { length: 6 }),
    sex1: varchar("sex1", { length: 6 }),
    mainIndex: varchar("main_index", { length: 6 }),
    email: varchar("email", { length: 100 }),
    extendedTime: varchar("extended_time", { length: 11 }),
    extendedDatefrom: varchar("extended_datefrom", { length: 11 }),
    extendedDateend: varchar("extended_dateend", { length: 11 }),
    extendedNote: varchar("extended_note", { length: 6 }),
    extendedBookNo: varchar("extended_book_no", { length: 6 }),
    extendedBookDate: varchar("extended_book_date", { length: 6 }),
    tel1: varchar("tel1", { length: 6 }),
    id: serial("id").primaryKey(),
  }
);

export const employeeinfo = pgTable(
  "employeeinfo",
  {
    empNo: varchar("emp_no"),
    empNam: varchar("emp_nam", { length: 64 }),
    secNo: varchar("sec_no"),
    birthPlace: varchar("birth_place", { length: 64 }),
    birthDat: varchar("birth_dat"),
    sex: varchar("sex", { length: 64 }),
    fsNo: varchar("fs_no"),
    fsDat: varchar("fs_dat"),
    fscNo: varchar("fsc_no"),
    idNo: varchar("id_no"),
    idDat: varchar("id_dat"),
    idPlace: varchar("id_place", { length: 64 }),
    natNo: varchar("nat_no"),
    naidNo: varchar("naid_no"),
    naidDat: varchar("naid_dat"),
    religion: varchar("religion", { length: 64 }),
    nationality: varchar("nationality", { length: 64 }),
    address: varchar("address", { length: 64 }),
    avNo: varchar("av_no"),
    stNo: varchar("st_no"),
    housNo: varchar("hous_no"),
    extendedService: varchar("extended_service", { length: 64 }),
    mobile: varchar("mobile", { length: 64 }),
    cardNo: varchar("card_no", { length: 64 }),
    marStatus: varchar("mar_status", { length: 64 }),
    marMot: varchar("mar_mot", { length: 64 }),
    spouseNam: varchar("spouse_nam", { length: 64 }),
    spouseNat: varchar("spouse_nat", { length: 64 }),
    childNo: varchar("child_no", { length: 64 }),
    mother: varchar("mother", { length: 64 }),
    bloodType: varchar("blood_type", { length: 64 }),
    empId: varchar("emp_id", { length: 64 }),
    empidDat: varchar("empid_dat"),
    fileNo: varchar("file_no"),
    empDat: varchar("emp_dat"),
    reEmpDat: varchar("re_emp_dat"),
    empType: varchar("emp_type", { length: 64 }),
    empTeacher: varchar("emp_teacher", { length: 64 }),
    positionNo: varchar("position_no", { length: 64 }),
    degree: varchar("degree", { length: 64 }),
    levl: varchar("levl", { length: 64 }),
    salary: varchar("salary", { length: 64 }),
    paycenterNo: varchar("paycenter_no", { length: 64 }),
    stopSalary: varchar("stop_salary", { length: 64 }),
    retired: varchar("retired", { length: 64 }),
    jobIndep: varchar("job_indep", { length: 200 }),
    noRetair: varchar("no_retair", { length: 64 }),
    empOrderNo: varchar("emp_order_no", { length: 64 }),
    vacCredit: varchar("vac_credit", { length: 64 }),
    isEmpTransfer: varchar("is_emp_transfer", { length: 64 }),
    isEmpTecknical: varchar("is_emp_tecknical", { length: 64 }),
    political: varchar("political", { length: 64 }),
    vacCreditTo: varchar("vac_credit_to", { length: 64 }),
    sickCreditTo: varchar("sick_credit_to", { length: 64 }),
    vacCreditTo1: varchar("vac_credit_to1", { length: 64 }),
    vacCredit1: varchar("vac_credit1", { length: 64 }),
    sickCredit1: varchar("sick_credit1"),
    sickCreditTo1: varchar("sick_credit_to1", { length: 64 }),
    sickCredit: varchar("sick_credit"),
    orderNo: varchar("order_no", { length: 64 }),
    posDat: varchar("pos_dat"),
    chB: varchar("ch_b", { length: 64 }),
    sex1: varchar("sex1", { length: 64 }),
    mainIndex: varchar("main_index", { length: 64 }),
    Email: varchar("Email", { length: 64 }),
    extendedTime: varchar("extended_time", { length: 64 }),
    extendedDatefrom: varchar("extended_datefrom", { length: 64 }),
    extendedDateend: varchar("extended_dateend", { length: 64 }),
    extendedNote: varchar("extended_note", { length: 64 }),
    extendedBookNo: varchar("extended_book_no", { length: 64 }),
    extendedBookDate: varchar("extended_book_date"),
    tel1: varchar("tel1", { length: 64 }),
    id: serial("id").primaryKey(),
  }
);

export const employees = pgTable(
  "employees",
  {
    empNo: integer("emp_no"),
    empNam: varchar("emp_nam", { length: 100 }),
    empName0: varchar("emp_name0", { length: 50 }),
    empName1: varchar("emp_name1", { length: 50 }),
    empName2: varchar("emp_name2", { length: 50 }),
    empName3: varchar("emp_name3", { length: 50 }),
    empName4: varchar("emp_name4", { length: 50 }),
    secNo: integer("sec_no"),
    birthPlace: varchar("birth_place", { length: 100 }),
    birthDat: varchar("birth_dat", { length: 100 }),
    sex: integer("sex"),
    fsNo: varchar("fs_no", { length: 100 }),
    fsDat: varchar("fs_dat", { length: 100 }),
    fscNo: varchar("fsc_no", { length: 100 }),
    idNo: varchar("id_no", { length: 100 }),
    idDat: varchar("id_dat", { length: 100 }),
    idPlace: varchar("id_place", { length: 100 }),
    natNo: integer("nat_no"),
    naidNo: varchar("naid_no", { length: 100 }),
    naidDat: varchar("naid_dat", { length: 100 }),
    religion: varchar("religion", { length: 100 }),
    nationality: varchar("nationality", { length: 100 }),
    address: varchar("address", { length: 100 }),
    avNo: varchar("av_no", { length: 100 }),
    stNo: varchar("st_no", { length: 100 }),
    housNo: varchar("hous_no", { length: 100 }),
    extendedService: integer("extended_service"),
    mobile: varchar("mobile", { length: 100 }),
    cardNo: varchar("card_no", { length: 100 }),
    marStatus: varchar("mar_status", { length: 100 }),
    marMot: integer("mar_mot"),
    spouseNam: varchar("spouse_nam", { length: 100 }),
    spouseNat: varchar("spouse_nat", { length: 100 }),
    childNo: varchar("child_no", { length: 100 }),
    mother: varchar("mother", { length: 100 }),
    bloodType: varchar("blood_type", { length: 100 }),
    empId: varchar("emp_id", { length: 100 }),
    empidDat: varchar("empid_dat", { length: 100 }),
    fileNo: varchar("file_no", { length: 100 }),
    empDat: timestamp("emp_dat", { withTimezone: false }),
    reEmpDat: varchar("re_emp_dat", { length: 100 }),
    empType: integer("emp_type"),
    empTeacher: varchar("emp_teacher", { length: 100 }),
    positionNo: varchar("position_no", { length: 100 }),
    degree: varchar("degree", { length: 100 }),
    levl: varchar("levl", { length: 100 }),
    salary: varchar("salary", { length: 100 }),
    paycenterNo: integer("paycenter_no"),
    stopSalary: integer("stop_salary"),
    retired: integer("retired"),
    jobIndep: varchar("job_indep", { length: 200 }),
    noRetair: varchar("no_retair", { length: 100 }),
    empOrderNo: varchar("emp_order_no", { length: 100 }),
    vacCredit: varchar("vac_credit", { length: 100 }),
    isEmpTransfer: integer("is_emp_transfer"),
    isEmpTecknical: varchar("is_emp_tecknical", { length: 100 }),
    political: integer("political"),
    vacCreditTo: varchar("vac_credit_to", { length: 100 }),
    sickCreditTo: varchar("sick_credit_to", { length: 100 }),
    vacCreditTo1: timestamp("vac_credit_to1", { withTimezone: false }),
    vacCredit1: varchar("vac_credit1", { length: 100 }),
    sickCredit1: varchar("sick_credit1", { length: 100 }),
    sickCreditTo1: varchar("sick_credit_to1", { length: 100 }),
    sickCredit: varchar("sick_credit", { length: 100 }),
    orderNo: varchar("order_no", { length: 100 }),
    posDat: varchar("pos_dat", { length: 100 }),
    chB: varchar("ch_b", { length: 100 }),
    sex1: varchar("sex1", { length: 100 }),
    mainIndex: varchar("main_index", { length: 100 }),
    email: varchar("email", { length: 100 }),
    extendedTime: varchar("extended_time", { length: 100 }),
    extendedDatefrom: varchar("extended_datefrom", { length: 100 }),
    extendedDateend: varchar("extended_dateend", { length: 100 }),
    extendedNote: varchar("extended_note", { length: 100 }),
    extendedBookNo: varchar("extended_book_no", { length: 100 }),
    extendedBookDate: varchar("extended_book_date", { length: 100 }),
    tel1: varchar("tel1", { length: 100 }),
    id: serial("id").primaryKey(),
  }
);

export const employeesInfo = pgTable(
  "employees_info",
  {
    empNo: integer("emp_no"),
    empNam: varchar("emp_nam", { length: 42 }),
    secNo: integer("sec_no"),
    birthPlace: varchar("birth_place", { length: 23 }),
    birthDat: varchar("birth_dat", { length: 19 }),
    sex: integer("sex"),
    fsNo: varchar("fs_no", { length: 8 }),
    fsDat: varchar("fs_dat", { length: 19 }),
    fscNo: varchar("fsc_no", { length: 10 }),
    idNo: varchar("id_no", { length: 7 }),
    idDat: varchar("id_dat", { length: 19 }),
    idPlace: varchar("id_place", { length: 22 }),
    natNo: integer("nat_no"),
    naidNo: varchar("naid_no", { length: 9 }),
    naidDat: varchar("naid_dat", { length: 19 }),
    religion: varchar("religion", { length: 5 }),
    nationality: varchar("nationality", { length: 5 }),
    address: varchar("address", { length: 30 }),
    avNo: varchar("av_no", { length: 6 }),
    stNo: varchar("st_no", { length: 5 }),
    housNo: varchar("hous_no", { length: 19 }),
    extendedService: integer("extended_service"),
    mobile: varchar("mobile", { length: 11 }),
    cardNo: varchar("card_no", { length: 7 }),
    marStatus: varchar("mar_status", { length: 5 }),
    marMot: integer("mar_mot"),
    spouseNam: varchar("spouse_nam", { length: 28 }),
    spouseNat: varchar("spouse_nat", { length: 4 }),
    childNo: varchar("child_no", { length: 4 }),
    mother: varchar("mother", { length: 36 }),
    bloodType: varchar("blood_type", { length: 6 }),
    empId: varchar("emp_id", { length: 4 }),
    empidDat: varchar("empid_dat", { length: 19 }),
    fileNo: varchar("file_no", { length: 4 }),
    empDat: timestamp("emp_dat", { withTimezone: false }),
    reEmpDat: varchar("re_emp_dat", { length: 19 }),
    empType: integer("emp_type"),
    empTeacher: varchar("emp_teacher", { length: 4 }),
    positionNo: varchar("position_no", { length: 4 }),
    degree: varchar("degree", { length: 7 }),
    levl: varchar("levl", { length: 7 }),
    salary: varchar("salary", { length: 12 }),
    paycenterNo: integer("paycenter_no"),
    stopSalary: integer("stop_salary"),
    retired: integer("retired"),
    jobIndep: varchar("job_indep", { length: 93 }),
    noRetair: varchar("no_retair", { length: 4 }),
    empOrderNo: varchar("emp_order_no", { length: 12 }),
    vacCredit: varchar("vac_credit", { length: 4 }),
    isEmpTransfer: integer("is_emp_transfer"),
    isEmpTecknical: varchar("is_emp_tecknical", { length: 6 }),
    political: integer("political"),
    vacCreditTo: varchar("vac_credit_to", { length: 19 }),
    sickCreditTo: varchar("sick_credit_to", { length: 26 }),
    vacCreditTo1: timestamp("vac_credit_to1", { withTimezone: false }),
    vacCredit1: varchar("vac_credit1", { length: 4 }),
    sickCredit1: varchar("sick_credit1", { length: 4 }),
    sickCreditTo1: varchar("sick_credit_to1", { length: 26 }),
    sickCredit: varchar("sick_credit", { length: 4 }),
    orderNo: varchar("order_no", { length: 8 }),
    posDat: varchar("pos_dat", { length: 19 }),
    chB: varchar("ch_b", { length: 4 }),
    sex1: varchar("sex1", { length: 4 }),
    mainIndex: varchar("main_index", { length: 4 }),
    email: varchar("email", { length: 4 }),
    extendedTime: varchar("extended_time", { length: 7 }),
    extendedDatefrom: varchar("extended_datefrom", { length: 19 }),
    extendedDateend: varchar("extended_dateend", { length: 19 }),
    extendedNote: varchar("extended_note", { length: 4 }),
    extendedBookNo: varchar("extended_book_no", { length: 4 }),
    extendedBookDate: varchar("extended_book_date", { length: 4 }),
    tel1: varchar("tel1", { length: 4 }),
    id: serial("id").primaryKey(),
    username: varchar("username", { length: 50 }),
  }
);

export const extTest = pgTable(
  "ext-test",
  {
    id: serial("id").primaryKey(),
    f1: varchar("f1", { length: 50 }),
    f2: varchar("f2", { length: 50 }),
    tdate: timestamp("tdate", { withTimezone: false }).defaultNow().notNull(),
  }
);

export const fcmTopics = pgTable(
  "fcm_topics",
  {
    id: serial("id").primaryKey(),
    topic: text("topic").notNull().unique(),
    dateAdded: timestamp("date_added", { withTimezone: false }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  }
);

export const federatedCredentials = pgTable(
  "federated_credentials",
  {
    userId: integer("user_id").notNull(),
    provider: text("provider").notNull(),
    subject: text("subject").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.provider, table.subject] }),
  ],
);

export const goalType = pgTable(
  "goal_type",
  {
    id: serial("id").primaryKey(),
    type: varchar("type", { length: 200 }).notNull(),
    description: text("description").notNull(),
    status: integer("status").notNull(),
    date: timestamp("date", { withTimezone: false }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("type").on(table.type),
  ],
);

export const goals = pgTable(
  "goals",
  {
    id: serial("id").primaryKey(),
    type: varchar("type", { length: 200 }).notNull(),
    subject: varchar("subject", { length: 200 }).notNull(),
    target: text("target").notNull(),
    startdate: date("startdate").notNull(),
    enddate: date("enddate").notNull(),
    description: text("description").notNull(),
    status: integer("status").notNull(),
    progress: varchar("progress", { length: 200 }).notNull(),
    datetime: timestamp("datetime", { withTimezone: false }).defaultNow().notNull(),
  }
);

export const holidays = pgTable(
  "holidays",
  {
    id: serial("id").primaryKey(),
    holidayName: varchar("holiday_name", { length: 200 }).notNull(),
    holidayDate: date("holiday_date").notNull(),
    datetime: timestamp("datetime", { withTimezone: false }).defaultNow().notNull(),
  }
);

export const leaves = pgTable(
  "leaves",
  {
    employee: text("employee").notNull(),
    startingAt: date("starting_at").notNull(),
    endingOn: date("ending_on").notNull(),
    days: integer("days").notNull(),
    reason: text("reason"),
    timeAdded: timestamp("time_added", { withTimezone: false }).defaultNow().notNull(),
    leavetype: integer("leavetype").default(2),
    id: serial("id").primaryKey(),
    action: integer("action").default(0),
    actions: text("actions").array().default(sql`'{}'::text[]`),
    destination: varchar("destination", { length: 50 }),
    leaveType: text("leave-type"),
  }
);

export const mail = pgTable(
  "mail",
  {
    id: serial("id").primaryKey(),
    fromName: varchar("from_name", { length: 200 }).notNull(),
    fromId: varchar("from_id", { length: 50 }).notNull(),
    toId: varchar("to_id", { length: 50 }).notNull(),
    subject: varchar("subject", { length: 50 }).notNull(),
    body: text("body").notNull(),
    attachment: varchar("attachment", { length: 50 }),
    isRead: boolean("is_read").default(false).notNull(),
    star: boolean("star").default(false).notNull(),
    snoozed: integer("snoozed").default(0).notNull(),
    drafts: integer("drafts").default(0).notNull(),
    important: integer("important").default(0).notNull(),
    trash: integer("trash").default(0).notNull(),
    date: timestamp("date", { withTimezone: false }).defaultNow().notNull(),
  }
);

export const mailpdf = pgTable(
  "mailpdf",
  {
    fromName: varchar("from_name", { length: 100 }).notNull(),
    fromId: varchar("from_id", { length: 50 }).notNull(),
    toId: varchar("to_id", { length: 50 }).notNull(),
    subject: text("subject").notNull(),
    fileName: text("file_name"),
    attachments: text("attachments"),
    date: timestamp("date", { withTimezone: false }).defaultNow().notNull(),
    star: integer("star"),
    id: serial("id").primaryKey(),
    actions: text("actions").array(),
    result: varchar("result", { length: 1 }).default("0"),
    read: varchar("read", { length: 1 }).default("0"),
    docnom: varchar("docnom", { length: 50 }),
    docdate: varchar("docdate", { length: 50 }),
    toemail: text("toemail").array(),
    attaches: text("attaches").array(),
  }
);

export const menus = pgTable(
  "menus",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 50 }),
    elements: text("elements"),
  }
);

export const ncEvolutions = pgTable(
  "nc_evolutions",
  {
    id: serial("id").primaryKey(),
    title: varchar("title", { length: 255 }).notNull(),
    titleDown: varchar("titleDown", { length: 255 }),
    description: varchar("description", { length: 255 }),
    batch: integer("batch"),
    checksum: varchar("checksum", { length: 255 }),
    status: integer("status"),
    created: timestamp("created", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  }
);

export const newtable = pgTable(
  "newtable",
  {
    name: varchar("name"),
    time: timestamp("time", { withTimezone: true }),
    id: serial("id"),
  }
);

export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 50 }),
    icon: varchar("icon", { length: 200 }),
    title: varchar("title", { length: 50 }),
    body: text("body"),
    url: varchar("url", { length: 200 }),
    source: varchar("source", { length: 50 }),
    destination: varchar("destination", { length: 50 }),
    time: timestamp("time", { withTimezone: false }),
    data: text("data"),
    read: integer("read").default(0),
  }
);

export const overtime = pgTable(
  "overtime",
  {
    id: serial("id").primaryKey(),
    employee: varchar("employee", { length: 200 }).notNull(),
    overtimeDate: date("overtime_date").notNull(),
    hours: varchar("hours", { length: 20 }).notNull(),
    type: varchar("type", { length: 200 }).notNull(),
    description: text("description").notNull(),
    datetime: timestamp("datetime", { withTimezone: false }).defaultNow().notNull(),
  }
);

export const permission = pgTable(
  "permission",
  {
    idMiss: integer("id_miss"),
    empNo: integer("emp_no"),
    orderNo: integer("order_no"),
    orderDat: varchar("order_dat", { length: 100 }),
    missType: varchar("miss_type", { length: 100 }),
    missPurpose: varchar("miss_purpose", { length: 100 }),
    missFrom: varchar("miss_from", { length: 100 }),
    missTo: varchar("miss_to", { length: 100 }),
    missSource: varchar("miss_source", { length: 100 }),
    missPageIndex: varchar("miss_page_index", { length: 100 }),
  }
);

export const preallpositions = pgTable(
  "preallpositions",
  {
    idAllpos: integer("id_allpos").unique(),
    empNo: integer("emp_no"),
    positionNo: integer("position_no"),
    posDat: date("pos_dat"),
    orderNo: varchar("order_no", { length: 11 }),
    allposPageIndex: varchar("allpos_page_index", { length: 6 }),
  }
);

export const preattribution = pgTable(
  "preattribution",
  {
    idAtr: integer("id_atr"),
    empNo: integer("emp_no"),
    atrPlace: varchar("atr_place", { length: 81 }),
    atrOrderNo: varchar("atr_order_no", { length: 14 }),
    atrOrderDat: date("atr_order_dat"),
    leftDat: date("left_dat"),
    atrDateFrom: date("atr_date_from"),
    atrDateTo: date("atr_date_to"),
    atrPageIndex: integer("atr_page_index"),
    atrNotes: varchar("atr_notes", { length: 306 }),
  }
);

export const precertifications = pgTable(
  "precertifications",
  {
    idCer: integer("id_cer").unique(),
    empNo: integer("emp_no"),
    sciQua: varchar("sci_qua", { length: 45 }),
    country: varchar("country", { length: 36 }),
    cerDat: varchar("cer_dat", { length: 15 }),
    inst: varchar("inst", { length: 53 }),
    specialization: varchar("specialization", { length: 56 }),
    equNo: varchar("equ_no", { length: 18 }),
    equDat: date("equ_dat"),
    usedCer: integer("used_cer"),
    depositionNo: varchar("deposition_no", { length: 18 }),
    depositionDat: date("deposition_dat"),
    advocationNo: varchar("advocation_no", { length: 17 }),
    advocationDat: date("advocation_dat"),
    advValidBokNo: varchar("adv_valid_bok_no", { length: 18 }),
    advValidBokDat: date("adv_valid_bok_dat"),
    validBokNo: varchar("valid_bok_no", { length: 14 }),
    validBokDat: date("valid_bok_dat"),
    university: varchar("university", { length: 53 }),
    college: varchar("college", { length: 53 }),
    department: varchar("department", { length: 53 }),
    certificPublic: varchar("certific_public", { length: 60 }),
    certPageIndex: varchar("cert_page_index", { length: 6 }),
    certify: varchar("certify", { length: 6 }),
    country1: varchar("country1", { length: 9 }),
    staeStu: varchar("stae_stu", { length: 6 }),
    unvOrderNo: varchar("unv_order_no", { length: 8 }),
    unvOorderDate: date("unv_oorder_date"),
    studyType: integer("study_type"),
    certifyType: varchar("certify_type", { length: 6 }),
  },
  (table) => [
    index("fki_empno").on(table.empNo),
  ],
);

export const predegree = pgTable(
  "predegree",
  {
    degId: integer("deg_id").unique(),
    degree: varchar("degree", { length: 17 }),
  }
);

export const predepartment = pgTable(
  "predepartment",
  {
    depNo: integer("dep_no").unique(),
    dirNo: integer("dir_no"),
    depNam: varchar("dep_nam", { length: 38 }),
    id: serial("id").primaryKey(),
  }
);

export const predirectorate = pgTable(
  "predirectorate",
  {
    dirNo: integer("dir_no").unique(),
    dirNam: varchar("dir_nam", { length: 38 }),
    id: serial("id").primaryKey(),
  }
);

export const preempQuit = pgTable(
  "preemp_quit",
  {
    idQuit: integer("id_quit").unique(),
    empNam: varchar("emp_nam", { length: 54 }),
    oldFileNo: integer("old_file_no"),
    depNo: integer("dep_no"),
    quitDat: date("quit_dat"),
    quitType: varchar("quit_type", { length: 11 }),
    orderNo: varchar("order_no", { length: 6 }),
    orderDate: date("order_date"),
    isReEmpDat: integer("is_re_emp_dat"),
  }
);

export const prejobtitle = pgTable(
  "prejobtitle",
  {
    jobTitleNo: integer("job_title_no").unique(),
    jobTitleNam: varchar("job_title_nam", { length: 44 }),
    degId: integer("deg_id"),
    jobType: integer("job_type"),
    id: serial("id").primaryKey(),
  }
);

export const premilSer = pgTable(
  "premil_ser",
  {
    idMil: integer("id_mil").unique(),
    empNo: integer("emp_no"),
    milFrom: date("mil_from"),
    milTo: date("mil_to"),
    milDay: integer("mil_day"),
    milMonth: integer("mil_month"),
    milYear: integer("mil_year"),
    milPageIndex: varchar("mil_page_index", { length: 6 }),
  }
);

export const premissions = pgTable(
  "premissions",
  {
    idMiss: integer("id_miss").unique(),
    empNo: integer("emp_no"),
    orderNo: varchar("order_no", { length: 12 }),
    orderDat: date("order_dat"),
    missType: varchar("miss_type", { length: 45 }),
    missPurpose: varchar("miss_purpose", { length: 141 }),
    missFrom: date("miss_from"),
    missTo: date("miss_to"),
    missSource: varchar("miss_source", { length: 56 }),
    missPageIndex: varchar("miss_page_index", { length: 6 }),
  }
);

export const prepayoff = pgTable(
  "prepayoff",
  {
    idPayoff: integer("id_payoff").unique(),
    empNo: integer("emp_no"),
    payoffDat: date("payoff_dat"),
    payOrderNo: varchar("pay_order_no", { length: 12 }),
    payOrderDat: date("pay_order_dat"),
    payoffDays: integer("payoff_days"),
    payoffPIndex: varchar("payoff_p_index", { length: 6 }),
  }
);

export const preposition = pgTable(
  "preposition",
  {
    positionNo: integer("position_no").unique(),
    positionNam: varchar("position_nam", { length: 45 }),
  }
);

export const prepriorEmp = pgTable(
  "preprior_emp",
  {
    idPemp: integer("id_pemp").unique(),
    empNo: integer("emp_no"),
    pempNam: varchar("pemp_nam", { length: 71 }),
    periodFrom: date("period_from"),
    periodTo: date("period_to"),
    pjobType: varchar("pjob_type", { length: 30 }),
    pjobOld: integer("pjob_old"),
    priorPIndex: varchar("prior_p_index", { length: 6 }),
  }
);

export const prepunishments = pgTable(
  "prepunishments",
  {
    idPunsh: integer("id_punsh").unique(),
    empNo: integer("emp_no"),
    punshType: varchar("punsh_type", { length: 14 }),
    punshNo: varchar("punsh_no", { length: 15 }),
    punshDat: date("punsh_dat"),
    pnotes: varchar("pnotes", { length: 102 }),
    pSide: varchar("p_side", { length: 56 }),
    punshPIndex: integer("punsh_p_index"),
    punshPayoffDay: varchar("punsh_payoff_day", { length: 6 }),
    id: serial("id").primaryKey(),
  }
);

export const preraises = pgTable(
  "preraises",
  {
    idRaise: integer("id_raise").unique(),
    rType: integer("r_type"),
    empNo: integer("emp_no"),
    rorderNo: integer("rorder_no"),
    rorderDat: date("rorder_dat"),
    jobTitleNo: integer("job_title_no"),
    lastrDat: date("lastr_dat"),
    degId: integer("deg_id"),
    degree: varchar("degree", { length: 11 }),
    levl: varchar("levl", { length: 11 }),
    empOld: integer("emp_old"),
    note: varchar("note", { length: 153 }),
    newSalary: integer("new_salary"),
    raisePageIndex: integer("raise_page_index"),
    id: serial("id").primaryKey(),
  },
  (table) => [
    index("fki_empname").on(table.empNo),
  ],
);

export const presciTitle = pgTable(
  "presci_title",
  {
    idSci: integer("id_sci").unique(),
    empNo: integer("emp_no"),
    jobTitleNo: integer("job_title_no"),
    sciTitleDat: date("sci_title_dat"),
    oldLong: varchar("old_long", { length: 30 }),
    oldDat: date("old_dat"),
    oldNo: varchar("old_no", { length: 14 }),
    sciPageIndex: varchar("sci_page_index", { length: 6 }),
  },
  (table) => [
    index("presci_title_job_title_no_idx").on(table.jobTitleNo),
  ],
);

export const presection = pgTable(
  "presection",
  {
    dirNo: integer("dir_no"),
    depNo: integer("dep_no"),
    secNo: integer("sec_no"),
    secNam: varchar("sec_nam", { length: 38 }),
  }
);

export const prethank = pgTable(
  "prethank",
  {
    idThanks: integer("id_thanks"),
    empNo: integer("emp_no"),
    thankSource: varchar("thank_source", { length: 150 }),
    thankNo: varchar("thank_no", { length: 20 }),
    thankDat: date("thank_dat"),
    thnotes: varchar("thnotes", { length: 395 }),
    peyridOld: varchar("peyrid_old", { length: 6 }),
    tpageIndex: varchar("tpage_index", { length: 6 }),
    id: serial("id").primaryKey(),
  }
);

export const pretransfer = pgTable(
  "pretransfer",
  {
    idTra: integer("id_tra").unique(),
    empNo: integer("emp_no"),
    traPlace: varchar("tra_place", { length: 74 }),
    traDat: date("tra_dat"),
    traOrderNo: varchar("tra_order_no", { length: 14 }),
    traOrderDat: date("tra_order_dat"),
    toFrom: integer("to_from"),
    traNotes: varchar("tra_notes", { length: 311 }),
    traPageIndex: varchar("tra_page_index", { length: 6 }),
    id: serial("id").primaryKey(),
  }
);

export const projects = pgTable(
  "projects",
  {
    projectTitle: varchar("project_title", { length: 100 }),
    client: varchar("client", { length: 100 }),
    team: varchar("team", { length: 100 }),
    priority: varchar("priority", { length: 100 }),
    startDate: varchar("start_date", { length: 100 }),
    deadline: varchar("deadline", { length: 100 }),
    workProgress: varchar("work_progress", { length: 100 }),
    status: varchar("status", { length: 100 }),
    actions: varchar("actions", { length: 100 }),
    id: serial("id").primaryKey(),
    price: integer("price"),
    department: text("department"),
    description: text("description"),
    files: text("files"),
  }
);

export const pushService = pgTable(
  "push_service",
  {
    id: serial("id").primaryKey(),
    username: text("username").notNull(),
    key: text("key").notNull(),
    date: timestamp("date", { withTimezone: false }),
  }
);

export const salaryInfo = pgTable(
  "salary_info",
  {
    id: serial("id"),
    empNo: integer("emp_no").notNull().primaryKey(),
    fname: varchar("fname", { length: 12 }).notNull(),
    mname: varchar("mname", { length: 11 }).notNull(),
    tname: varchar("tname", { length: 19 }).notNull(),
    sname: varchar("sname", { length: 7 }),
    jobType: varchar("job_type", { length: 16 }).notNull(),
    status: varchar("status", { length: 5 }).notNull(),
    level: varchar("level", { length: 8 }).notNull(),
    designation: varchar("designation", { length: 26 }).notNull(),
    degree: varchar("degree", { length: 10 }).notNull(),
    bsalary: integer("bsalary").notNull(),
    tax: integer("tax"),
    deduction: integer("deduction").notNull(),
    position: varchar("position", { length: 10 }),
    maritalAllow: integer("marital_allow"),
    childAllow: integer("child_allow"),
    degreeAllow: integer("degree_allow"),
    positionAllow: integer("position_allow"),
    riskAllow: integer("risk_allow"),
    extraAllow: varchar("extra_allow", { length: 30 }),
    monitorAllow: varchar("monitor_allow", { length: 30 }),
    universityAllow: integer("university_allow"),
    fixedAllow: varchar("fixed_allow", { length: 30 }),
    geoposAllow: integer("geopos_allow"),
    printingAllow: varchar("printing_allow", { length: 30 }),
    skillAllow: varchar("skill_allow", { length: 30 }),
    technicalAllow: varchar("technical_allow", { length: 30 }),
    presidentalAllow: varchar("presidental_allow", { length: 30 }),
    engineeringAllow: varchar("engineering_allow", { length: 30 }),
    externalAllow: varchar("external_allow", { length: 30 }),
    otherAllow: integer("other_allow").notNull(),
    totalAllow: integer("total_allow").notNull(),
    netSalary: integer("net_salary").notNull(),
    payMethod: varchar("pay_method", { length: 8 }).notNull(),
    iban: varchar("iban", { length: 23 }),
    username: varchar("username", { length: 50 }),
    IBAN: text("IBAN"),
  },
  (table) => [
    uniqueIndex("id").on(table.id),
  ],
);

export const salaryInfo1 = pgTable(
  "salary_info1",
  {
    empNo: integer("emp_no").notNull().primaryKey(),
    fname: varchar("fname", { length: 12 }).notNull(),
    mname: varchar("mname", { length: 11 }).notNull(),
    tname: varchar("tname", { length: 19 }).notNull(),
    sname: varchar("sname", { length: 7 }),
    jobType: varchar("job_type", { length: 16 }).notNull(),
    status: varchar("status", { length: 5 }).notNull(),
    level: varchar("level", { length: 8 }).notNull(),
    designation: varchar("designation", { length: 26 }).notNull(),
    degree: varchar("degree", { length: 10 }).notNull(),
    bsalary: integer("bsalary").notNull(),
    tax: integer("tax"),
    deduction: integer("deduction").notNull(),
    position: varchar("position", { length: 10 }),
    maritalAllow: integer("marital_allow"),
    childAllow: integer("child_allow"),
    degreeAllow: integer("degree_allow"),
    positionAllow: integer("position_allow"),
    riskAllow: integer("risk_allow"),
    extraAllow: varchar("extra_allow", { length: 30 }),
    monitorAllow: varchar("monitor_allow", { length: 30 }),
    universityAllow: integer("university_allow"),
    fixedAllow: varchar("fixed_allow", { length: 30 }),
    geoposAllow: integer("geopos_allow"),
    printingAllow: varchar("printing_allow", { length: 30 }),
    skillAllow: varchar("skill_allow", { length: 30 }),
    technicalAllow: varchar("technical_allow", { length: 30 }),
    presidentalAllow: varchar("presidental_allow", { length: 30 }),
    engineeringAllow: varchar("engineering_allow", { length: 30 }),
    externalAllow: varchar("external_allow", { length: 30 }),
    otherAllow: integer("other_allow").notNull(),
    totalAllow: integer("total_allow").notNull(),
    netSalary: integer("net_salary").notNull(),
    payMethod: varchar("pay_method", { length: 8 }).notNull(),
    iban: varchar("iban", { length: 23 }),
    uid: varchar("uid", { length: 36 }),
    id: integer("id").notNull(),
  }
);

export const salbanktab = pgTable(
  "salbanktab",
  {
    bankNo: integer("bank_no").unique(),
    bankCode: varchar("bank_code", { length: 17 }),
    bankNam: varchar("bank_nam", { length: 33 }),
  }
);

export const salborrower = pgTable(
  "salborrower",
  {
    borrowNo: integer("borrow_no").unique(),
    borrowNam: varchar("borrow_nam", { length: 89 }),
  }
);

export const salcertcode = pgTable(
  "salcertcode",
  {
    cerId: integer("cer_id").unique(),
    cerNam: varchar("cer_nam", { length: 15 }),
  }
);

export const salcutoff = pgTable(
  "salcutoff",
  {
    cutNo: integer("cut_no").unique(),
    cutNam: varchar("cut_nam", { length: 38 }),
    calMeth: integer("cal_meth"),
    perAmm: integer("per_amm"),
    cashAmm: integer("cash_amm"),
    limitFrom: integer("limit_from"),
    limitTo: integer("limit_to"),
    allEmp: integer("all_emp"),
    classId: integer("class_id"),
    cutMod: integer("cut_mod"),
    c1: integer("c1"),
  }
);

export const saldept = pgTable(
  "saldept",
  {
    deptNo: integer("dept_no").unique(),
    deptNam: varchar("dept_nam", { length: 89 }),
    classId: integer("class_id"),
    d1: integer("d1"),
  }
);

export const saljobtitle = pgTable(
  "saljobtitle",
  {
    jobTitleNo: integer("job_title_no").unique(),
    jobTitleNam: varchar("job_title_nam", { length: 44 }),
    degree1: integer("degree1"),
    degNam: varchar("deg_nam", { length: 12 }),
    dirNo: integer("dir_no"),
    sieCod: varchar("sie_cod", { length: 6 }),
    j1: integer("j1"),
  }
);

export const salmotive = pgTable(
  "salmotive",
  {
    motNo: integer("mot_no").unique(),
    motNam: varchar("mot_nam", { length: 50 }),
    calMeth: integer("cal_meth"),
    perAmm: integer("per_amm"),
    cashAmm: integer("cash_amm"),
    permenant: integer("permenant"),
    allEmp: integer("all_emp"),
    classId: integer("class_id"),
    m1: integer("m1"),
  }
);

export const salsalarycode = pgTable(
  "salsalarycode",
  {
    idSalary: integer("id_salary").unique(),
    degree: integer("degree"),
    levl: integer("levl"),
    salary: integer("salary"),
    cutPersent: integer("cut_persent"),
  }
);

export const session = pgTable(
  "session",
  {
    sid: varchar("sid").notNull().primaryKey(),
    sess: json("sess").notNull(),
    expire: timestamp("expire", { withTimezone: false, precision: 6 }).notNull(),
  },
  (table) => [
    index("IDX_session_expire").on(table.expire),
  ],
);

export const students = pgTable(
  "students",
  {
    id: serial("id").primaryKey(),
    photo: varchar("photo", { length: 300 }),
    name: varchar("name", { length: 300 }),
    gender: varchar("gender", { length: 300 }),
    class: varchar("class", { length: 300 }),
    section: varchar("section", { length: 300 }),
    parents: varchar("parents", { length: 300 }),
    address: varchar("address", { length: 300 }),
    dateOfBirth: varchar("date_of_birth", { length: 300 }),
    mphone: varchar("mphone", { length: 300 }),
    eMail: varchar("e_mail", { length: 300 }),
  }
);

export const studentsattendance = pgTable(
  "studentsattendance",
  {
    id: serial("id").primaryKey(),
    name: text("name"),
    date: date("date").array(),
    timestamp: date("timestamp").defaultNow(),
    notes: text("notes"),
    courseid: text("courseid"),
    coursename: text("coursename"),
    stid: text("stid"),
    dates: text("dates").array(),
  }
);

export const task1 = pgTable(
  "task1",
  {
    id: serial("id").primaryKey(),
    task: varchar("task", { length: 64 }),
    department: varchar("department", { length: 64 }),
    assignto: varchar("assignto", { length: 64 }),
    priority: varchar("priority"),
    startdate: date("startdate").defaultNow(),
    deadline: date("deadline"),
    progress: integer("progress"),
    status: varchar("status", { length: 16 }),
  }
);

export const tasks = pgTable(
  "tasks",
  {
    id: serial("id").primaryKey(),
    fromName: varchar("from_name", { length: 50 }).notNull(),
    taskId: varchar("task_id", { length: 50 }).notNull(),
    fromId: varchar("from_id", { length: 50 }).notNull(),
    toId: varchar("to_id", { length: 50 }).notNull(),
    task: varchar("task", { length: 255 }).notNull(),
    startDate: timestamp("start_date", { withTimezone: false }).defaultNow().notNull(),
    endDate: timestamp("end_date", { withTimezone: false }).default(sql`'0001-01-01 00:00:00'::timestamp`).notNull(),
    status: varchar("status", { length: 30 }).notNull(),
    type: varchar("type", { length: 50 }).notNull(),
    attachment: varchar("attachment", { length: 200 }).notNull(),
  }
);

export const teachers = pgTable(
  "teachers",
  {
    id: serial("id").primaryKey(),
    photo: varchar("photo", { length: 300 }),
    name: varchar("name", { length: 300 }),
    gender: varchar("gender", { length: 300 }),
    class: varchar("class", { length: 300 }),
    subject: varchar("subject", { length: 300 }),
    section: varchar("section", { length: 300 }),
    address: varchar("address", { length: 300 }),
    phone: varchar("phone", { length: 300 }),
    eMail: varchar("e_mail", { length: 300 }),
  }
);

export const test = pgTable(
  "test",
  {
    text: varchar("text", { length: 50 }).notNull(),
    id: serial("id").primaryKey(),
  }
);

export const todos = pgTable(
  "todos",
  {
    ownerId: integer("owner_id").notNull(),
    title: text("title").notNull(),
    completed: integer("completed"),
    id: serial("id").primaryKey(),
  }
);

export const tokens = pgTable(
  "tokens",
  {
    elId: text("el_id").notNull(),
    token: text("token").notNull(),
    active: text("active").notNull(),
    time: timestamp("time", { withTimezone: false }).defaultNow().notNull(),
    id: serial("id").primaryKey(),
  }
);

export const userRole = pgTable(
  "user_role",
  {
    id: serial("id").primaryKey(),
    role: varchar("role", { length: 100 }).notNull(),
    date: timestamp("date", { withTimezone: false }).defaultNow().notNull(),
  }
);

export const users = pgTable(
  "users",
  {
    firstname: text("firstname"),
    lastname: text("lastname"),
    username: text("username"),
    email: text("email").notNull(),
    password: text("password"),
    phone: text("phone"),
    address: text("address"),
    picture: text("picture"),
    datetime: timestamp("datetime", { withTimezone: false }).defaultNow().notNull(),
    hashedPassword: bytea("hashed_password"),
    name: text("name"),
    id: serial("id").primaryKey(),
    departmentId: integer("department_id"),
    position: integer("position"),
    permission: integer("permission"),
    linked: integer("linked").default(0),
    vapidpublicKey: text("vapidpublicKey"),
    vapidprivateKey: text("vapidprivateKey"),
    uid: text("uid").unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    uniqueIndex("email").on(table.email),
  ],
);

export const usersTodos = pgTable(
  "users_todos",
  {
    username: text("username").unique(),
    hashedPassword: bytea("hashed_password"),
    salt: bytea("salt"),
    name: text("name"),
    id: serial("id").primaryKey(),
  }
);
